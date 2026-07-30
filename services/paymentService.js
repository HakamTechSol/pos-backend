const { Payment, Booking, Hall, User, Notification, AuditLog } = require('../models');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const { NOTIFICATION_TYPES, ROLES } = require('../utils/constants');
const eventBus = require('./eventBus');

const ENTITY_TYPES = {
  USER: 'user',
  HALL: 'hall',
  BOOKING: 'booking',
  PAYMENT: 'payment'
};

const ACTIONS = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete'
};

class PaymentService {
  calculateBookingStatus(booking, netPaid) {
    const currentStatus = booking.status;
    const totalAmount = parseFloat(booking.total_amount);

    if (currentStatus === 'completed' || currentStatus === 'cancelled') {
      return currentStatus;
    }

    const minAdvance = totalAmount * 0.1;
    if (netPaid >= minAdvance && netPaid < totalAmount) {
      return 'confirmed';
    }

    return 'pending';
  }

  async createAuditLog(userId, action, entityType, entityId, oldValue = null, newValue = null) {
    try {
      await AuditLog.create({
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        old_value: oldValue,
        new_value: newValue
      });
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  async getAccessibleBooking(bookingId, userId, role) {
    const booking = await Booking.findByPk(bookingId, {
      include: [{ model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'] }]
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    if (role === ROLES.OWNER && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized', 403);
    }

    if (role === ROLES.MANAGER && booking.hall.manager_id !== userId && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized', 403);
    }

    return booking;
  }

  async getPaymentsByBooking(bookingId, userId, role) {
    const booking = await this.getAccessibleBooking(bookingId, userId, role);

    const payments = await Payment.findAll({
      where: { booking_id: bookingId },
      include: [
        { model: User, as: 'collectedBy', attributes: ['id', 'name'] }
      ],
      order: [['payment_date', 'DESC']]
    });

    return {
      booking: {
        id: booking.id,
        customer_name: booking.customer_name,
        total_amount: parseFloat(booking.total_amount),
        advance_amount: parseFloat(booking.advance_amount),
        remaining_amount: parseFloat(booking.remaining_amount),
        hall_id: booking.hall_id
      },
      payments: payments.map(p => ({
        ...p.toJSON(),
        amount: parseFloat(p.amount)
      }))
    };
  }

  async addPayment(paymentData, userId, role) {
    const booking = await this.getAccessibleBooking(paymentData.booking_id, userId, role);

    if (booking.status === 'cancelled') {
      throw new AppError('Cannot add payment to cancelled booking', 400);
    }

    if (paymentData.payment_type === 'refund') {
      const maxRefund = parseFloat(booking.advance_amount);
      if (paymentData.amount > maxRefund) {
        throw new AppError(`Maximum refund amount is ${maxRefund}`, 400);
      }
    } else {
      const maxPayment = parseFloat(booking.remaining_amount);
      if (paymentData.amount > maxPayment) {
        throw new AppError(`Payment exceeds remaining balance of ${maxPayment}`, 400);
      }
    }

    const payment = await Payment.create({
      ...paymentData,
      created_by: userId
    });

    await this.createAuditLog(
      userId,
      ACTIONS.CREATE,
      ENTITY_TYPES.PAYMENT,
      payment.id,
      null,
      {
        booking_id: paymentData.booking_id,
        amount: paymentData.amount,
        payment_type: paymentData.payment_type,
        payment_method: paymentData.payment_method
      }
    );

    const totalPaid = await Payment.findAll({
      where: {
        booking_id: booking.id,
        payment_type: { [Op.not]: 'refund' }
      }
    });

    const totalRefunded = await Payment.findAll({
      where: {
        booking_id: booking.id,
        payment_type: 'refund'
      }
    });

    const paidAmount = totalPaid.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const refundedAmount = totalRefunded.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const netPaid = paidAmount - refundedAmount;

    await booking.update({
      advance_amount: netPaid,
      remaining_amount: parseFloat(booking.total_amount) - netPaid
    });

    await Notification.create({
      user_id: booking.created_by,
      title: 'Payment Received',
      message: `Payment of ${paymentData.amount} received for booking #${booking.id}`,
      type: NOTIFICATION_TYPES.PAYMENT
    });

    eventBus.emitPaymentAdded(payment.toJSON(), booking.id, userId);

    return this.getPaymentsByBooking(booking.id, userId, role);
  }

  async deletePayment(paymentId, userId, role) {
    const payment = await Payment.findByPk(paymentId, {
      include: [{ model: Booking, as: 'booking', include: [{ model: Hall, as: 'hall', attributes: ['id', 'owner_id', 'manager_id'] }] }]
    });

    if (!payment) {
      throw new AppError('Payment not found', 404);
    }

    const booking = payment.booking;

    if (role === ROLES.OWNER && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized', 403);
    }

    if (role === ROLES.MANAGER && booking.hall.manager_id !== userId && booking.hall.owner_id !== userId) {
      throw new AppError('Not authorized', 403);
    }

    if (booking.status === 'completed') {
      throw new AppError('Cannot delete payment from completed booking', 400);
    }

    if (booking.status === 'cancelled') {
      throw new AppError('Cannot delete payment from cancelled booking', 400);
    }

    const paymentData = {
      amount: payment.amount,
      payment_type: payment.payment_type,
      booking_id: payment.booking_id
    };

    await payment.destroy();

    await this.createAuditLog(
      userId,
      ACTIONS.DELETE,
      ENTITY_TYPES.PAYMENT,
      paymentId,
      paymentData
    );

    const totalPaid = await Payment.findAll({
      where: {
        booking_id: booking.id,
        payment_type: { [Op.not]: 'refund' }
      }
    });

    const totalRefunded = await Payment.findAll({
      where: {
        booking_id: booking.id,
        payment_type: 'refund'
      }
    });

    const paidAmount = totalPaid.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const refundedAmount = totalRefunded.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    const netPaid = paidAmount - refundedAmount;

    const nextStatus = this.calculateBookingStatus(booking, netPaid);

    await booking.update({
      advance_amount: netPaid,
      remaining_amount: parseFloat(booking.total_amount) - netPaid,
      status: nextStatus
    });

    eventBus.emitPaymentDeleted(paymentId, booking.id, userId);

    return { message: 'Payment deleted successfully', hall_id: booking.hall_id, booking_id: booking.id };
  }

  async getPaymentHistory(userId, role, options = {}) {
    const { page = 1, limit = 10, from_date, to_date, payment_type } = options;
    const offset = (page - 1) * limit;

    const where = {};
    const bookingInclude = {
        model: Booking,
        as: 'booking',
        include: [
          { model: User, as: 'creator' },
          { model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'], required: true }
        ]
      };

    if (from_date) where.payment_date = { ...where.payment_date, [Op.gte]: from_date };
    if (to_date) where.payment_date = { ...where.payment_date, [Op.lte]: to_date };
    if (payment_type) where.payment_type = payment_type;

    if (role === ROLES.OWNER) {
      bookingInclude.include[1].where = { owner_id: userId };
    } else if (role === ROLES.MANAGER) {
      bookingInclude.include[1].where = { manager_id: userId };
    }

    const { count, rows } = await Payment.findAndCountAll({
      where,
      include: [
        bookingInclude,
        { model: User, as: 'collectedBy', attributes: ['id', 'name'] }
      ],
      distinct: true,
      limit: parseInt(limit),
      offset,
      order: [['payment_date', 'DESC']]
    });

    return {
      payments: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async getPendingPayments(userId, role) {
    const where = {
      remaining_amount: { [Op.gt]: 0 },
      status: { [Op.in]: ['pending', 'confirmed'] },
      event_date: { [Op.gte]: new Date() }
    };

    const include = [
      { model: Hall, as: 'hall', attributes: ['id', 'name', 'owner_id', 'manager_id'], required: true }
    ];

    if (role === ROLES.OWNER) {
      include[0].where = { owner_id: userId };
    } else if (role === ROLES.MANAGER) {
      include[0].where = { manager_id: userId };
    }

    const bookings = await Booking.findAll({
      where,
      include,
      order: [['event_date', 'ASC']]
    });

    return bookings;
  }
}

module.exports = new PaymentService();
