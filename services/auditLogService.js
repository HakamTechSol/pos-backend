const { AuditLog, User } = require('../models');
const { Op } = require('sequelize');

class AuditLogService {
  async createLog(userId, action, entityType, entityId, oldValue = null, newValue = null, ipAddress = null) {
    return await AuditLog.create({
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      old_value: oldValue,
      new_value: newValue,
      ip_address: ipAddress
    });
  }

  async getAllLogs(options = {}) {
    const { page = 1, limit = 20, user_id, action, entity_type, from_date, to_date } = options;
    const offset = (page - 1) * limit;

    const where = {};

    if (user_id) where.user_id = user_id;
    if (action) where.action = action;
    if (entity_type) where.entity_type = entity_type;
    if (from_date || to_date) {
      where.created_at = {};
      if (from_date) where.created_at[Op.gte] = new Date(from_date);
      if (to_date) where.created_at[Op.lte] = new Date(to_date + 'T23:59:59');
    }

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'role']
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset
    });

    return {
      logs: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async getLogsByUser(userId, options = {}) {
    return this.getAllLogs({ ...options, user_id: userId });
  }

  async getLogsByEntity(entityType, entityId) {
    const logs = await AuditLog.findAll({
      where: {
        entity_type: entityType,
        entity_id: entityId
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['created_at', 'DESC']]
    });

    return logs;
  }

  async getRecentActivity(limit = 20) {
    const logs = await AuditLog.findAll({
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'role']
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit)
    });

    return logs;
  }
}

module.exports = new AuditLogService();
