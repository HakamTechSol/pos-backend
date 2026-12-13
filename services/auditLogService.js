const { AuditLog, User, Property, Booking, Staff, Payment } = require('../models');
const { Op, fn, col } = require('sequelize');
const { ROLES } = require('../utils/constants');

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

  async getHallIds(userId, role) {
    const rows = await Property.findAll({
      where: role === ROLES.OWNER ? { owner_id: userId } : { manager_id: userId },
      attributes: ['id'],
      raw: true
    });
    return rows.map((r) => r.id);
  }

  async getManagerUserIds(ownerId) {
    const rows = await User.findAll({
      where: { owner_id: ownerId },
      attributes: ['id'],
      raw: true
    });
    return rows.map((r) => r.id);
  }

  async getBookingIds(hallIds) {
    const rows = await Booking.findAll({
      where: { hall_id: { [Op.in]: hallIds } },
      attributes: ['id'],
      raw: true
    });
    return rows.map((r) => r.id);
  }

  async getStaffIds(hallIds) {
    const rows = await Staff.findAll({
      where: { assigned_hall_id: { [Op.in]: hallIds } },
      attributes: ['id'],
      raw: true
    });
    return rows.map((r) => r.id);
  }

  async getPaymentIds(hallIds) {
    const rows = await Payment.findAll({
      include: [
        {
          model: Booking,
          as: 'booking',
          attributes: [],
          required: true,
          where: { hall_id: { [Op.in]: hallIds } }
        }
      ],
      attributes: ['id'],
      raw: true
    });
    return rows.map((r) => r.id);
  }

  // Tenant scoping for the polymorphic audit_logs table.
  // Admin: unscoped (all tenants).
  // Owner: logs whose acted-on entity (booking/hall/staff/payment) belongs to
  //        their own halls, OR whose user_id is one of their own managers.
  //        Their OWN actions are only visible via the entity-tied branches.
  // Manager: strictly logs tied to their assigned hall(s).
  // Returns a where-fragment to AND into the main query, or null when unscoped.
  async buildTenantScope(user) {
    if (!user) return null;
    if (user.role === ROLES.ADMIN) return null;

    const hallIds = await this.getHallIds(user.id, user.role);
    const scope = [];

    if (hallIds.length) {
      scope.push({ entity_type: 'booking', entity_id: { [Op.in]: (await this.getBookingIds(hallIds)).map(String) } });
      scope.push({ entity_type: 'hall', entity_id: { [Op.in]: hallIds.map(String) } });
      scope.push({ entity_type: 'staff', entity_id: { [Op.in]: (await this.getStaffIds(hallIds)).map(String) } });
      scope.push({ entity_type: 'payment', entity_id: { [Op.in]: (await this.getPaymentIds(hallIds)).map(String) } });
    }

    if (user.role === ROLES.OWNER) {
      const managerIds = await this.getManagerUserIds(user.id);
      if (managerIds.length) {
        scope.push({ entity_type: 'user', entity_id: { [Op.in]: managerIds.map(String) } });
        scope.push({ user_id: { [Op.in]: managerIds } });
      }
    }

    if (!scope.length) {
      return { id: { [Op.lt]: 0 } };
    }

    return { [Op.or]: scope };
  }

  async buildFilterWhere(options = {}) {
    const where = {};
    const { user_id, action, entity_type, from_date, to_date } = options;

    if (user_id) where.user_id = user_id;
    if (action) where.action = action;
    if (entity_type) where.entity_type = entity_type;
    if (from_date || to_date) {
      where.created_at = {};
      if (from_date) where.created_at[Op.gte] = new Date(from_date);
      if (to_date) where.created_at[Op.lte] = new Date(to_date + 'T23:59:59');
    }

    return where;
  }

  async getAllLogs(options = {}) {
    const { page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    const where = await this.buildFilterWhere(options);
    const scope = await this.buildTenantScope(options.user);
    if (scope) Object.assign(where, scope);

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

    const logs = rows.map((log) => {
      const l = log.toJSON();
      l.user_name = l.user?.name || null;
      return l;
    });

    return {
      logs,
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

  async getLogsByEntity(entityType, entityId, user) {
    const where = {
      entity_type: entityType,
      entity_id: entityId
    };
    const scope = await this.buildTenantScope(user);
    if (scope) Object.assign(where, scope);

    const rows = await AuditLog.findAll({
      where,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['created_at', 'DESC']]
    });

    const logs = rows.map((log) => {
      const l = log.toJSON();
      l.user_name = l.user?.name || null;
      return l;
    });

    return logs;
  }

  async getRecentActivity(user, limit = 20) {
    const where = {};
    const scope = await this.buildTenantScope(user);
    if (scope) Object.assign(where, scope);

    const rows = await AuditLog.findAll({
      where,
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

    const logs = rows.map((log) => {
      const l = log.toJSON();
      l.user_name = l.user?.name || null;
      return l;
    });

    return logs;
  }

  // Aggregates over the FULL scoped dataset (no row/page limit).
  async getActivityStats(options = {}) {
    const { days = 7, action, entity_type, user_id, from_date, to_date } = options;
    const daysVal = parseInt(days) || 7;

    const where = await this.buildFilterWhere({ action, entity_type, user_id, from_date, to_date });
    if (!where.created_at) where.created_at = {};
    const startDate = from_date
      ? new Date(from_date)
      : new Date(new Date().getTime() - daysVal * 24 * 60 * 60 * 1000);
    where.created_at[Op.gte] = startDate;
    if (to_date) where.created_at[Op.lte] = new Date(to_date + 'T23:59:59');

    const scope = await this.buildTenantScope(options.user);
    if (scope) Object.assign(where, scope);

    const totalActivities = await AuditLog.count({ where });

    const uniqueUsers = await AuditLog.count({
      where,
      distinct: true,
      col: 'user_id'
    });

    const actionRows = await AuditLog.findAll({
      where,
      attributes: ['action', [fn('COUNT', col('AuditLog.id')), 'count']],
      group: ['AuditLog.action'],
      order: [[fn('COUNT', col('AuditLog.id')), 'DESC']],
      raw: true
    });

    const topUserRows = await AuditLog.findAll({
      where,
      attributes: ['user_id', [fn('COUNT', col('AuditLog.id')), 'count']],
      group: ['AuditLog.user_id'],
      order: [[fn('COUNT', col('AuditLog.id')), 'DESC']],
      limit: 5,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['name'],
          required: false
        }
      ],
      raw: true
    });

    const actionBreakdown = {};
    actionRows.forEach((r) => {
      actionBreakdown[r.action] = r.count;
    });

    const topUsers = topUserRows.map((r) => ({
      name: r['user.name'] || 'Unknown',
      count: r.count
    }));

    return {
      total_activities: totalActivities,
      unique_users: uniqueUsers,
      action_breakdown: actionBreakdown,
      top_users: topUsers,
      period_days: daysVal
    };
  }
}

module.exports = new AuditLogService();
