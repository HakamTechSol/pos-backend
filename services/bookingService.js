const { Booking, BookingItem, Hall, Payment, User, Notification, AuditLog } = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const eventBus = require('./eventBus');
const AppError = require('../utils/AppError');
const { calculateTotal } = require('../utils/helpers');
const { BOOKING_STATUS, BOOKING_STATE_MACHINE, ITEM_TYPES, NOTIFICATION_TYPES, ROLES } = require('../utils/constants');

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

  buildHallAccessWhere(userId, role) {
    return role === ROLES.OWNER ? { owner_id: userId } : { manager_id: userId };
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

  async assertBookingAccess(bookingId, userId, role, options = {}) {
    const booking = await Booking.findByPk(bookingId, {
      include: [
        { model: Hall, as: 'hall', attributes: ['id', 'owner_id', 'manager_id', 'name', 'rent_amount', 'property_type', 'address'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] },
        { model: BookingItem, as: 'items' }
      ],
      ...options
    });

    if (!booking) {
      throw new AppError('Booking not found', 404);
    }

    const hasAccess = role === ROLES.OWNER
      ? booking.hall?.owner_id === userId
      : booking.hall?.manager_id === userId;

    if (!hasAccess) {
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
        required: true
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
        { host_name: { [Op.like]: `%${search}%` } }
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

    const hasAccess = role === ROLES.OWNER
      ? booking.hall.owner_id === userId
      : booking.hall.manager_id === userId;

    if (!hasAccess) {
      throw new AppError('Not authorized to view this booking', 403);
    }

    return booking;
  }

  async createBooking(bookingData, userId, role = ROLES.OWNER) {
    const eventDate = new Date(bookingData.event_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (eventDate < today) {
      throw new AppError('Cannot book for a past date', 400);
    }

    try {
      const result = await sequelize.transaction(async (transaction) => {
        const hall = await this.getAccessibleHall(bookingData.hall_id, userId, role, transaction);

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

        const items = this.buildBookingItems(bookingData.items || [], hall);
        const totalAmount = calculateTotal(items);

        const booking = await Booking.create({
          hall_id: bookingData.hall_id,
          customer_name: bookingData.customer_name,
          host_name: bookingData.host_name,
          phone: bookingData.phone,
          address: bookingData.address,
          event_date: bookingData.event_date,
          event_type: bookingData.event_type,
          event_time: bookingData.event_time,
          guest_count: bookingData.guest_count || 0,
          notes: bookingData.notes,
          total_amount: totalAmount,
          advance_amount: 0,
          remaining_amount: totalAmount,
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

        return { booking, hall, totalAmount };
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
        { id: result.booking.id, hall_id: result.booking.hall_id, hall: { user_id: result.hall.owner_id } },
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

      if (updateData.hall_id || updateData.event_date) {
        const hallId = updateData.hall_id || booking.hall_id;
        const eventDate = updateData.event_date || booking.event_date;

        await this.getAccessibleHall(hallId, userId, role, transaction);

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
        event_type: booking.event_type,
        total_amount: booking.total_amount,
        status: booking.status
      };

      await booking.update(updateData, { transaction });
      return { oldValue, updateData };
    });

    await this.createAuditLog(userId, 'update', 'booking', bookingId, result.oldValue, result.updateData);
    return this.getBookingById(bookingId, userId, role);
  }

  async cancelBooking(bookingId, userId, role) {
    const booking = await this.assertBookingAccess(bookingId, userId, role);

    if (!BOOKING_STATE_MACHINE.canTransition(booking.status, BOOKING_STATUS.CANCELLED)) {
      throw new AppError(`Cannot cancel booking in '${booking.status}' status.`, 400);
    }

    await booking.update({ status: BOOKING_STATUS.CANCELLED });
    await this.createAuditLog(userId, 'cancel', 'booking', bookingId, { status: booking.status }, { status: BOOKING_STATUS.CANCELLED });

    await this.createNotification(
      booking.hall.owner_id,
      'Booking Cancelled',
      `Booking for ${booking.customer_name} on ${booking.event_date} has been cancelled`,
      NOTIFICATION_TYPES.BOOKING
    );

    return { message: 'Booking cancelled successfully', hall_id: booking.hall_id };
  }

  async confirmBooking(bookingId, userId, role) {
    const booking = await this.assertBookingAccess(bookingId, userId, role);
    if (!BOOKING_STATE_MACHINE.canTransition(booking.status, BOOKING_STATUS.CONFIRMED)) {
      throw new AppError(`Cannot confirm booking in '${booking.status}' status. Only pending bookings can be confirmed.`, 400);
    }

    const minAdvance = parseFloat(booking.total_amount) * 0.1;
    if (parseFloat(booking.advance_amount) < minAdvance) {
      throw new AppError(`Minimum 10% advance payment (${minAdvance.toFixed(2)}) required to confirm booking`, 400);
    }

    await booking.update({ status: BOOKING_STATUS.CONFIRMED });
    await this.createAuditLog(userId, 'confirm', 'booking', bookingId, { status: booking.status }, { status: BOOKING_STATUS.CONFIRMED });
    return this.getBookingById(bookingId, userId, role);
  }

  async completeBooking(bookingId, userId, role) {
    const booking = await this.assertBookingAccess(bookingId, userId, role);
    if (!BOOKING_STATE_MACHINE.canTransition(booking.status, BOOKING_STATUS.COMPLETED)) {
      throw new AppError(`Cannot complete booking in '${booking.status}' status. Only confirmed bookings can be completed.`, 400);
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
      attributes: ['id', 'event_date', 'event_type', 'customer_name', 'status'],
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
        status: { [Op.in]: ['pending', 'confirmed'] }
      },
      include: [
        {
          model: Hall,
          as: 'hall',
          attributes: ['id', 'name', 'owner_id', 'manager_id'],
          where: this.buildHallAccessWhere(userId, role),
          required: true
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
