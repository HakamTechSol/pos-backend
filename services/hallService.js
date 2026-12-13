const { Hall, Booking, User, AuditLog } = require('../models');
const { Op } = require('sequelize');
const eventBus = require('./eventBus');
const AppError = require('../utils/AppError');
const { ROLES, getDataScope } = require('../utils/constants');

const ENTITY_TYPES = {
  HALL: 'hall'
};

const ACTIONS = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete'
};

class HallService {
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

  buildAccessWhere(userId, role) {
    return getDataScope({ id: userId, role });
  }

  async ensureManagerBelongsToOwner(managerId, ownerId) {
    if (!managerId) return null;

    const manager = await User.findOne({
      where: {
        id: managerId,
        role: ROLES.MANAGER,
        is_active: true
      }
    });

    if (!manager) {
      throw new AppError('Assigned manager not found', 404);
    }

    return manager;
  }

  async getAllHalls(userId, role, options = {}) {
    const { page = 1, limit = 10, type, is_active } = options;
    const offset = (page - 1) * limit;
    const where = {
      ...this.buildAccessWhere(userId, role)
    };

    if (type) where.property_type = type;
    if (is_active !== undefined && is_active !== '') {
      where.is_active = is_active === 'true';
    }

    const { count, rows } = await Hall.findAndCountAll({
      where,
      include: [
        { model: User, as: 'owner', attributes: ['id', 'name', 'email'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'], required: false }
      ],
      limit: parseInt(limit, 10),
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      halls: rows,
      pagination: {
        total: count,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async getHallById(hallId, userId, role) {
    const hall = await Hall.findOne({
      where: {
        id: hallId,
        ...this.buildAccessWhere(userId, role)
      },
      include: [
        { model: User, as: 'owner', attributes: ['id', 'name', 'email'] },
        { model: User, as: 'manager', attributes: ['id', 'name', 'email'], required: false }
      ]
    });

    if (!hall) {
      throw new AppError('Venue not found', 404);
    }

    return hall;
  }

  async createHall(hallData, userId) {
    await this.ensureManagerBelongsToOwner(hallData.manager_id, userId);

    const existingHall = await Hall.findOne({
      where: {
        owner_id: userId,
        name: hallData.name
      }
    });

    if (existingHall) {
      throw new AppError('Venue with this name already exists', 400);
    }

    const hall = await Hall.create({
      ...hallData,
      owner_id: userId
    });

    await this.createAuditLog(
      userId,
      ACTIONS.CREATE,
      ENTITY_TYPES.HALL,
      hall.id,
      null,
      { name: hall.name, type: hall.type, location: hall.location, manager_id: hall.manager_id }
    );

    eventBus.emitHallCreated(hall, userId);
    return hall;
  }

  async updateHall(hallId, updateData, userId, role) {
    const hall = await Hall.findOne({
      where: { id: hallId, ...this.buildAccessWhere(userId, role) }
    });

    if (!hall) {
      throw new AppError('Venue not found', 404);
    }

    await this.ensureManagerBelongsToOwner(updateData.manager_id, userId);

    if (updateData.name && updateData.name !== hall.name) {
      const existingHall = await Hall.findOne({
        where: {
          owner_id: hall.owner_id,
          name: updateData.name,
          id: { [Op.ne]: hallId }
        }
      });

      if (existingHall) {
        throw new AppError('Venue with this name already exists', 400);
      }
    }

    const oldValue = {
      name: hall.name,
      type: hall.type,
      location: hall.location,
      capacity: hall.capacity,
      rent: hall.rent,
      manager_id: hall.manager_id
    };

    await hall.update(updateData);

    await this.createAuditLog(
      userId,
      ACTIONS.UPDATE,
      ENTITY_TYPES.HALL,
      hall.id,
      oldValue,
      updateData
    );

    eventBus.emitHallUpdated(hall, userId);
    return hall;
  }

  async deleteHall(hallId, userId, role) {
    const hall = await Hall.findOne({
      where: { id: hallId, ...this.buildAccessWhere(userId, role) }
    });

    if (!hall) {
      throw new AppError('Venue not found', 404);
    }

    const activeBookings = await Booking.count({
      where: {
        hall_id: hallId,
        status: { [Op.in]: ['pending'] },
        event_date: { [Op.gte]: new Date() }
      }
    });

    if (activeBookings > 0) {
      throw new AppError('Cannot delete venue with active bookings', 400);
    }

    const hallData = { name: hall.name, type: hall.type, owner_id: hall.owner_id };
    await hall.destroy();

    await this.createAuditLog(
      userId,
      ACTIONS.DELETE,
      ENTITY_TYPES.HALL,
      hallId,
      hallData
    );

    eventBus.emitHallDeleted(hallId, userId);
    return { message: 'Venue deleted successfully' };
  }

  async checkAvailability(hallId, date, userId, role, excludeBookingId = null) {
    const hall = await Hall.findOne({
      where: {
        id: hallId,
        ...this.buildAccessWhere(userId, role)
      }
    });

    if (!hall) {
      throw new AppError('Not authorized to access this venue', 403);
    }

    const where = {
      hall_id: hallId,
      event_date: date,
      status: { [Op.ne]: 'cancelled' }
    };

    if (excludeBookingId) {
      where.id = { [Op.ne]: excludeBookingId };
    }

    const booking = await Booking.findOne({ where });

    if (booking) {
      return {
        available: false,
        message: 'Venue is already booked for this date',
        existingBooking: {
          id: booking.id,
          customer_name: booking.customer_name,
          event_start_time: booking.event_start_time,
          event_end_time: booking.event_end_time,
          status: booking.status
        }
      };
    }

    return { available: true, message: 'Venue is available for booking' };
  }

  async getHallStats(hallId, userId, role) {
    const hall = await Hall.findOne({
      where: {
        id: hallId,
        ...this.buildAccessWhere(userId, role)
      }
    });

    if (!hall) {
      throw new AppError('Venue not found', 404);
    }

    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    const totalBookings = await Booking.count({ where: { hall_id: hallId } });
    const upcomingBookings = await Booking.count({
      where: {
        hall_id: hallId,
        event_date: { [Op.gte]: today },
        status: { [Op.in]: ['pending'] }
      }
    });
    const completedBookings = await Booking.count({
      where: { hall_id: hallId, status: 'completed' }
    });
    const thisMonthBookings = await Booking.count({
      where: {
        hall_id: hallId,
        event_date: { [Op.between]: [startOfMonth, endOfMonth] }
      }
    });

    return {
      hall_id: hallId,
      hall_name: hall.name,
      total_bookings: totalBookings,
      upcoming_bookings: upcomingBookings,
      completed_bookings: completedBookings,
      this_month_bookings: thisMonthBookings
    };
  }
}

module.exports = new HallService();
