const { Booking, BookingItem, Hall, Payment, User, Notification, AuditLog, Setting } = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const eventBus = require('./eventBus');
const AppError = require('../utils/AppError');
const { calculateTotal } = require('../utils/helpers');
const { BOOKING_STATUS, BOOKING_STATE_MACHINE, ITEM_TYPES, NOTIFICATION_TYPES, ROLES, getDataScope } = require('../utils/constants');

function timeToMinutes(time) {
  if (!time) return null;
  const parts = String(time).split(':');
  if (parts.length < 2) return null;
  const hours = parseInt(parts[0], 10);
  const minutes = parseInt(parts[1], 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

class BookingService {
  async createAuditLog(userId, action, entityType, entityId, oldValue = null, newValue = null) {
    try {
      await AuditLog.create({
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: String(entityId),
        old_value: oldValue,
        new_value: newValue
      });
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  async validateBufferConflict(bookingId, hallId, eventDate, startTime, endTime, transaction = null) {
    const setting = await Setting.findOne({ where: { key: 'buffer_time_minutes' }, transaction });
    const bufferMinutes = setting ? parseInt(setting.value, 10) || 0 : 0;
    if (bufferMinutes <= 0) return;

    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    if (startMin === null || endMin === null) return;

    const where = {
      hall_id: hallId,
      event_date: eventDate,
      status: { [Op.notIn]: ['cancelled'] }
    };
    if (bookingId) {
      where.id = { [Op.ne]: bookingId };
    }

    const others = await Booking.findAll({
      where,
      attributes: ['id', 'event_start_time', 'event_end_time'],
      transaction
    });

    const intervals = [{ id: null, start: startMin, end: endMin, startLabel: startTime, endLabel: endTime, isNew: true }];

    for (const other of others) {
      const otherStart = timeToMinutes(other.event_start_time);
      const otherEnd = timeToMinutes(other.event_end_time);
      if (otherStart === null || otherEnd === null) continue;
      intervals.push({
        id: other.id,
        start: otherStart,
        end: otherEnd,
        startLabel: other.event_start_time,
        endLabel: other.event_end_time,
        isNew: false
      });
    }

    intervals.sort((a, b) => a.start - b.start);

    for (let i = 1; i < intervals.length; i++) {
      const prev = intervals[i - 1];
      const next = intervals[i];
      const gap = next.start - prev.end;
      if (gap >= bufferMinutes) continue;

      if (next.isNew) {
        const nextAvailableStart = minutesToTime(prev.end + bufferMinutes);
        throw new AppError(
          `Time slot conflicts with booking #${prev.id} (${prev.startLabel} - ${prev.endLabel}). ` +
          `A ${bufferMinutes}-minute buffer between bookings is required; ` +
          `earliest available start time is ${nextAvailableStart}.`,
          409
        );
      }

      if (prev.isNew) {
        const latestAllowedEnd = minutesToTime(next.start - bufferMinutes);
        throw new AppError(
          `Time slot conflicts with booking #${next.id} (${next.startLabel} - ${next.endLabel}). ` +
          `A ${bufferMinutes}-minute buffer between bookings is required; ` +
          `latest allowed end time is ${latestAllowedEnd}.`,
          409
        );
      }
    }
  }

  buildHallAccessWhere(userId, role) {
    return getDataScope({ id: userId, role });
  }

  normalizeBookingItem(item = {}) {
    const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
    const unitPrice = parseFloat(item.unit_price || 0);
    const totalPrice = parseFloat(item.total_price ?? quantity * unitPrice);

    return {
      item_name: item.item_name,
      item_type: item.item_type,
      quantity,
      unit_price: unitPrice,
      total_price: totalPrice
    };
  }

  buildBookingItems(items = [], hall) {
    const normalizedItems = items.map((item) => this.normalizeBookingItem(item));
    const hasBaseRent = normalizedItems.some((item) => item.item_type === ITEM_TYPES.VENUE_RENT);
    const venueRent = parseFloat(hall.rent || 0);

    if (!hasBaseRent && venueRent > 0) {
      normalizedItems.unshift({
        item_name: `${hall.name} Venue Rent`,
        item_type: ITEM_TYPES.VENUE_RENT,
        quantity: 1,
        unit_price: venueRent,
        total_price: venueRent
      });
    }

    return normalizedItems;
  }

  async getAccessibleHall(hallId, userId, role, transaction) {
    const hall = await Hall.findOne({
      where: {
        id: hallId,
        ...this.buildHallAccessWhere(userId, role)
      },
      transaction
    });

    if (!hall) {
      throw new AppError('Venue not found or not assigned', 404);
    }

    return hall;
  }

  canAccessBooking(role, userId, hall) {
    if (role === ROLES.ADMIN) {
      return true;
    }
    if (!hall) {
      return false;
    }
    if (role === ROLES.OWNER) {
      return hall.owner_id === userId;
    }
    if (role === ROLES.MANAGER) {
      return hall.manager_id === userId;
    }
    return false;
  }

  async assertBookingAccess(bookingId, userId, role, options = {}) {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        { model: Hall, as: 'hall', attributes: ['id', 'owner_id', 'manager_id', 'name', 'rent_amount', 'property_type', 'address', 'capacity'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        { model: BookingItem, as: 'items' }
      ],
      ...options
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    if (!this.canAccessBooking(role, userId, booking.hall)) {
      throw new AppError('Not authorized to access this booking', 403);
    }

    return booking;
  }

  async getAllBookings(userId, role, options = {}) {
    const { page = 1, limit = 10, hall_id, status, from_date, to_date, search } = options;
    const offset = (page - 1) * limit;
    const where = {};
    const include = [
      {
        model: Hall,
        as: 'hall',
        attributes: ['id', 'name', 'property_type', 'owner_id', 'manager_id', 'rent_amount', 'address'],
        where: this.buildHallAccessWhere(userId, role),
        required: true,
        paranoid: false
      },
      { model: User, as: 'creator', attributes: ['id', 'name'] },
      { model: BookingItem, as: 'items', attributes: ['id', 'item_name', 'item_type', 'quantity', 'unit_price', 'total_price'] }
    ];

    if (hall_id) where.hall_id = hall_id;
    if (status) where.status = status;
    if (from_date) where.event_date = { ...where.event_date, [Op.gte]: from_date };
    if (to_date) where.event_date = { ...where.event_date, [Op.lte]: to_date };
    if (search) {
      where[Op.or] = [
        { customer_name: { [Op.like]: `%${search}%` } },
        { phone: { [Op.like]: `%${search}%` } },
        { host_name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } }
      ];
    }

    const { count, rows } = await Booking.findAndCountAll({
      where,
      include,
      distinct: true,
      limit: parseInt(limit, 10),
      offset,
      order: [['event_date', 'DESC']]
    });

    return {
      bookings: rows.map((booking) => {
        const data = booking.toJSON();
        data.total_amount = parseFloat(data.total_amount);
        data.advance_amount = parseFloat(data.advance_amount);
        data.remaining_amount = parseFloat(data.remaining_amount);
        return data;
      }),
      pagination: {
        total: count,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async getBookingById(bookingId, userId, role) {
    const booking = await Booking.findOne({
      where: { id: bookingId },
      include: [
        { model: Hall, as: 'hall', attributes: ['id', 'name', 'property_type', 'rent_amount', 'address', 'owner_id', 'manager_id'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        { model: BookingItem, as: 'items' },
        { model: Payment, as: 'payments', include: [{ model: User, as: 'collectedBy', attributes: ['id', 'name'] }] }
      ]
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    if (!this.canAccessBooking(role, userId, booking.hall)) {
      throw new AppError('Not authorized to view this booking', 403);
    }

    return booking;
  }

  async createBooking(bookingData, userId, role = ROLES.ADMIN) {
    const eventDate = new Date(bookingData.event_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (eventDate < today) {
      throw new AppError('Cannot book for a past date', 400);
    }

    try {
      const result = await sequelize.transaction(async (transaction) => {
        const hall = await this.getAccessibleHall(bookingData.hall_id, userId, role, transaction);

        await this.validateBufferConflict(
          null,
          bookingData.hall_id,
          bookingData.event_date,
          bookingData.event_start_time,
          bookingData.event_end_time,
          transaction
        );

        const existingBooking = await Booking.findOne({
          where: {
            hall_id: bookingData.hall_id,
            event_date: bookingData.event_date,
            status: { [Op.notIn]: ['cancelled'] }
          },
          transaction
        });

        if (existingBooking) {
          throw new AppError('Venue is already booked for this date', 409);
        }

        const guestCount = parseInt(bookingData.guest_count, 10) || 0;
        if (guestCount > hall.capacity) {
          throw new AppError(`Guest count (${guestCount}) exceeds hall capacity of ${hall.capacity}`, 400);
        }

        const items = this.buildBookingItems(bookingData.items || [], hall);
        const totalAmount = calculateTotal(items);
        const advanceAmount = parseFloat(bookingData.advance_amount) || 0;

        if (advanceAmount > totalAmount) {
          throw new AppError(`Advance amount (${advanceAmount}) cannot exceed total amount (${totalAmount})`, 400);
        }

        const booking = await Booking.create({
          hall_id: bookingData.hall_id,
          customer_name: bookingData.customer_name,
          host_name: bookingData.host_name,
          email: bookingData.email || null,
          phone: bookingData.phone,
          address: bookingData.address,
          event_date: bookingData.event_date,
          event_start_time: bookingData.event_start_time,
          event_end_time: bookingData.event_end_time,
          guest_count: bookingData.guest_count || 0,
          notes: bookingData.notes,
          total_amount: totalAmount,
          advance_amount: advanceAmount,
          remaining_amount: totalAmount - advanceAmount,
          created_by: userId
        }, { transaction });

        if (items.length > 0) {
          await BookingItem.bulkCreate(
            items.map((item) => ({
              ...this.normalizeBookingItem(item),
              booking_id: booking.id
            })),
            { transaction }
          );
        }

        if (advanceAmount > 0) {
          const today = new Date().toISOString().split('T')[0];
          await Payment.create({
            booking_id: booking.id,
            amount: advanceAmount,
            payment_type: 'advance',
            payment_method: 'cash',
            payment_date: today,
            created_by: userId
          }, { transaction });
        }

        return { booking, hall, totalAmount, advanceAmount };
      });

      await this.createAuditLog(
        userId,
        'create',
        'booking',
        result.booking.id,
        null,
        {
          customer_name: bookingData.customer_name,
          hall_id: bookingData.hall_id,
          event_date: bookingData.event_date,
          total_amount: result.totalAmount
        }
      );

      await this.createNotification(
        result.hall.owner_id,
        'New Booking',
        `New booking created for ${result.hall.name} on ${bookingData.event_date}`,
        NOTIFICATION_TYPES.BOOKING
      );

      if (result.hall.manager_id && result.hall.manager_id !== result.hall.owner_id) {
        await this.createNotification(
          result.hall.manager_id,
          'New Booking',
          `New booking created for ${result.hall.name} on ${bookingData.event_date}`,
          NOTIFICATION_TYPES.BOOKING
        );
      }

      eventBus.emitBookingCreated(
        { id: result.booking.id, hall_id: result.booking.hall_id, hall: { id: result.hall.id, owner_id: result.hall.owner_id } },
        userId
      );

      return this.getBookingById(result.booking.id, userId, role);
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
        throw new AppError('Venue is already booked for this date', 409);
      }
      throw error;
    }
  }

  async updateBooking(bookingId, updateData, userId, role) {
    const result = await sequelize.transaction(async (transaction) => {
      const booking = await this.assertBookingAccess(bookingId, userId, role, { transaction });

      if (booking.status === 'completed') {
        throw new AppError('Cannot update completed booking', 400);
      }

      await this.validateBufferConflict(
        bookingId,
        updateData.hall_id || booking.hall_id,
        updateData.event_date || booking.event_date,
        updateData.event_start_time || booking.event_start_time,
        updateData.event_end_time || booking.event_end_time,
        transaction
      );

      let targetHall = null;
      if (updateData.hall_id || updateData.event_date) {
        const hallId = updateData.hall_id || booking.hall_id;
        const eventDate = updateData.event_date || booking.event_date;

        targetHall = await this.getAccessibleHall(hallId, userId, role, transaction);

        const existingBooking = await Booking.findOne({
          where: {
            hall_id: hallId,
            event_date: eventDate,
            id: { [Op.ne]: bookingId },
            status: { [Op.notIn]: ['cancelled'] }
          },
          transaction
        });

        if (existingBooking) {
          throw new AppError('Venue is already booked for this date', 409);
        }
      }

      const hallForCapacity = targetHall || booking.hall;
      const guestCount = parseInt(updateData.guest_count ?? booking.guest_count, 10) || 0;
      if (guestCount > hallForCapacity.capacity) {
        throw new AppError(`Guest count (${guestCount}) exceeds hall capacity of ${hallForCapacity.capacity}`, 400);
      }

      let nextItems = null;
      if (updateData.items) {
        await BookingItem.destroy({ where: { booking_id: bookingId }, transaction });
        const hall = updateData.hall_id && updateData.hall_id !== booking.hall_id
          ? await this.getAccessibleHall(updateData.hall_id, userId, role, transaction)
          : booking.hall;

        nextItems = this.buildBookingItems(updateData.items, hall);
        await BookingItem.bulkCreate(
          nextItems.map((item) => ({
            ...this.normalizeBookingItem(item),
            booking_id: bookingId
          })),
          { transaction }
        );
        delete updateData.items;
      }

      const itemsForTotal = nextItems || await BookingItem.findAll({ where: { booking_id: bookingId }, transaction });
      const totalAmount = calculateTotal(itemsForTotal);
      const paidAmount = parseFloat(booking.advance_amount || 0);

      updateData.total_amount = totalAmount;
      updateData.remaining_amount = Math.max(totalAmount - paidAmount, 0);

      const oldValue = {
        customer_name: booking.customer_name,
        event_date: booking.event_date,
        event_start_time: booking.event_start_time,
        event_end_time: booking.event_end_time,
        total_amount: booking.total_amount,
        status: booking.status
      };

      await booking.update(updateData, { transaction });
      return { oldValue, updateData };
    });

    await this.createAuditLog(userId, 'update', 'booking', bookingId, result.oldValue, result.updateData);
    return this.getBookingById(bookingId, userId, role);
  }

  async cancelBooking(bookingId, userId, role, returnedAmount = 0) {
    const booking = await this.assertBookingAccess(bookingId, userId, role);

    if (!BOOKING_STATE_MACHINE.canTransition(booking.status, BOOKING_STATUS.CANCELLED)) {
      throw new AppError(`Cannot cancel booking in '${booking.status}' status.`, 400);
    }

    const returnAmount = parseFloat(returnedAmount) || 0;

    try {
      const result = await sequelize.transaction(async (transaction) => {
        const allPayments = await Payment.findAll({
          where: { booking_id: bookingId },
          attributes: ['amount', 'payment_type'],
          transaction
        });

        const totalPaid = allPayments
          .filter(p => p.payment_type !== 'returned_money')
          .reduce((sum, p) => sum + parseFloat(p.amount), 0);

        if (returnAmount > totalPaid) {
          throw new AppError(`Returned amount (${returnAmount}) cannot exceed total paid (${totalPaid})`, 400);
        }

        const netPaid = totalPaid - returnAmount;

        await booking.update({
          status: BOOKING_STATUS.CANCELLED,
          advance_amount: netPaid,
          remaining_amount: 0
        }, { transaction });

        if (returnAmount > 0) {
          const today = new Date().toISOString().split('T')[0];
          await Payment.create({
            booking_id: bookingId,
            amount: returnAmount,
            payment_type: 'returned_money',
            payment_method: 'cash',
            payment_date: today,
            created_by: userId
          }, { transaction });
        }

        await this.createAuditLog(
          userId, 'cancel', 'booking', bookingId,
          { status: booking.status },
          { status: BOOKING_STATUS.CANCELLED, returned_amount: returnAmount }
        );

        return { hall_id: booking.hall_id, returned_amount: returnAmount };
      });

      await this.createNotification(
        booking.hall.owner_id,
        'Booking Cancelled',
        `Booking for ${booking.customer_name} on ${booking.event_date} has been cancelled${returnAmount > 0 ? `. Rs. ${returnAmount} returned.` : ''}`,
        NOTIFICATION_TYPES.BOOKING
      );

      return { message: 'Booking cancelled successfully', hall_id: result.hall_id };
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError' || error.original?.code === 'ER_DUP_ENTRY') {
        throw new AppError('Failed to cancel booking', 409);
      }
      throw error;
    }
  }

  async completeBooking(bookingId, userId, role) {
    const booking = await this.assertBookingAccess(bookingId, userId, role);
    if (!BOOKING_STATE_MACHINE.canTransition(booking.status, BOOKING_STATUS.COMPLETED)) {
      throw new AppError(`Cannot complete booking in '${booking.status}' status. Only pending bookings can be completed.`, 400);
    }
    if (parseFloat(booking.remaining_amount) > 0) {
      throw new AppError('Cannot complete booking with pending payments', 400);
    }

    await booking.update({ status: BOOKING_STATUS.COMPLETED });
    await this.createAuditLog(userId, 'complete', 'booking', bookingId, { status: booking.status }, { status: BOOKING_STATUS.COMPLETED });
    return this.getBookingById(bookingId, userId, role);
  }

  async getCalendarData(hallId, month, year, userId, role) {
    const hall = await this.getAccessibleHall(hallId, userId, role);
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const bookings = await Booking.findAll({
      where: {
        hall_id: hallId,
        event_date: { [Op.between]: [startDate, endDate] },
        status: { [Op.notIn]: ['cancelled'] }
      },
      attributes: ['id', 'event_date', 'event_start_time', 'event_end_time', 'customer_name', 'status'],
      order: [['event_date', 'ASC']]
    });

    return {
      hall_id: hallId,
      hall_name: hall.name,
      month,
      year,
      bookings
    };
  }

  async getUpcomingBookings(userId, role, days = 7) {
    const today = new Date();
    const endDate = new Date();
    endDate.setDate(today.getDate() + days);

    return Booking.findAll({
      where: {
        event_date: { [Op.between]: [today, endDate] },
        status: { [Op.in]: ['pending'] }
      },
      include: [
        {
          model: Hall,
          as: 'hall',
          attributes: ['id', 'name', 'owner_id', 'manager_id'],
          where: this.buildHallAccessWhere(userId, role),
          required: true,
          paranoid: false
        }
      ],
      order: [['event_date', 'ASC']]
    });
  }

  async createNotification(userId, title, message, type) {
    if (!userId) return;
    await Notification.create({ user_id: userId, title, message, type });
  }
}

module.exports = new BookingService();
