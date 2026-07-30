const { User, AuditLog, Staff, Hall } = require('../models');
const { Op } = require('sequelize');
const { generateToken, generateRefreshToken, verifyToken } = require('../utils/helpers');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');

const ENTITY_TYPES = {
  USER: 'user'
};

const ACTIONS = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LOGIN: 'login',
  LOGOUT: 'logout',
  TOGGLE_STATUS: 'toggle_status'
};

class AuthService {
  async createAuditLog(userId, action, entityType, entityId, newValue = null, ipAddress = null) {
    try {
      await AuditLog.create({
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: String(entityId),
        new_value: newValue,
        ip_address: ipAddress
      });
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  async ensureSingleOwner(excludeUserId = null) {
    const where = { role: ROLES.OWNER };
    if (excludeUserId) {
      where.id = { [Op.ne]: excludeUserId };
    }

    const existingOwner = await User.findOne({ where });
    if (existingOwner) {
      throw new AppError('Only one owner is allowed in the system', 400);
    }
  }

  async register(userData, adminUserId = null) {
    const existingUser = await User.findOne({ where: { email: userData.email } });
    if (existingUser) {
      throw new AppError('Email already registered', 400);
    }

    const user = await User.create({
      ...userData,
      role: ROLES.MANAGER
    });

    await this.createAuditLog(
      adminUserId || user.id,
      ACTIONS.CREATE,
      ENTITY_TYPES.USER,
      user.id,
      { email: user.email, role: user.role, name: user.name }
    );

    return {
      user: user.toJSON()
    };
  }

  async login(email, password, ipAddress = null) {
    const user = await User.scope('all').findOne({ where: { email } });

    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    if (!user.is_active) {
      throw new AppError('Account is deactivated', 401);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }

    await this.createAuditLog(
      user.id,
      ACTIONS.LOGIN,
      ENTITY_TYPES.USER,
      user.id,
      { email: user.email, role: user.role },
      ipAddress
    );

    const token = generateToken(user.id, user.role, user.token_version);
    const refreshToken = generateRefreshToken(user.id, user.token_version);

    return {
      user: user.toJSON(),
      token,
      refreshToken
    };
  }

  async getProfile(userId) {
    const user = await User.findByPk(userId, {
      attributes: { exclude: ['password'] }
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    return user;
  }

  async changePassword(userId, oldPassword, newPassword) {
    const user = await User.scope('all').findByPk(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const isMatch = await user.comparePassword(oldPassword);
    if (!isMatch) {
      throw new AppError('Current password is incorrect', 400);
    }

    user.password = newPassword;
    await user.save();

    return { message: 'Password changed successfully' };
  }

  async getAllUsers(options = {}) {
    const { page = 1, limit = 10, role, is_active } = options;
    const offset = (page - 1) * limit;
    const where = {};

    if (role) where.role = role;
    if (is_active !== undefined) where.is_active = is_active === 'true';

    const { count, rows } = await User.scope('all').findAndCountAll({
      where,
      attributes: { exclude: ['password'] },
      limit: parseInt(limit, 10),
      offset,
      order: [['created_at', 'DESC']]
    });

    const userIds = rows.map((user) => user.id);
    const [staffCounts, managedHallCounts] = await Promise.all([
      userIds.length
        ? Staff.findAll({
            where: { created_by: userIds },
            attributes: ['created_by', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'staff_count']],
            group: ['created_by'],
            raw: true
          })
        : [],
      userIds.length
        ? Hall.findAll({
          where: { manager_id: userIds },
          attributes: ['manager_id', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'managed_properties_count']],
          group: ['manager_id'],
          raw: true
        })
        : []
    ]);

    const staffCountMap = new Map(staffCounts.map((item) => [Number(item.created_by), Number(item.staff_count)]));
    const managedHallMap = new Map(managedHallCounts.map((item) => [Number(item.manager_id), Number(item.managed_properties_count)]));
    const users = rows.map((user) => {
      const value = user.toJSON();
      return {
        ...value,
        staff_count: staffCountMap.get(user.id) || 0,
        managed_halls_count: managedHallMap.get(user.id) || 0
      };
    });

    return {
      users,
      pagination: {
        total: count,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        pages: Math.ceil(count / limit)
      }
    };
  }

  async updateUser(userId, updateData, adminUserId = null) {
    const user = await User.scope('all').findByPk(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.role === ROLES.OWNER) {
      throw new AppError('Owner account cannot be edited from this screen', 403);
    }

    const safeUpdateData = {
      name: updateData.name,
      email: updateData.email,
      phone: updateData.phone
    };

    Object.keys(safeUpdateData).forEach((key) => safeUpdateData[key] === undefined && delete safeUpdateData[key]);
    await user.update(safeUpdateData);

    await this.createAuditLog(
      adminUserId || user.id,
      ACTIONS.UPDATE,
      ENTITY_TYPES.USER,
      user.id,
      safeUpdateData
    );

    return user.toJSON();
  }

  async setUserPassword(userId, newPassword, adminUserId = null) {
    const user = await User.scope('all').findByPk(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.role === ROLES.OWNER) {
      throw new AppError('Owner password cannot be reset from this screen', 403);
    }

    user.password = newPassword;
    await user.save();

    await this.createAuditLog(
      adminUserId || userId,
      ACTIONS.UPDATE,
      ENTITY_TYPES.USER,
      user.id,
      { password_reset: true }
    );

    return { message: 'User password updated successfully' };
  }

  async toggleUserStatus(userId, adminUserId = null) {
    const user = await User.scope('all').findByPk(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.role === ROLES.OWNER) {
      throw new AppError('Cannot deactivate owner', 403);
    }

    const nextStatus = !user.is_active;
    await user.update({ is_active: nextStatus });

    await this.createAuditLog(
      adminUserId || userId,
      ACTIONS.TOGGLE_STATUS,
      ENTITY_TYPES.USER,
      user.id,
      { now_active: nextStatus }
    );

    return { message: `Manager ${nextStatus ? 'activated' : 'deactivated'} successfully` };
  }

  async deleteUser(userId, adminUserId = null) {
    const user = await User.scope('all').findByPk(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (user.role === ROLES.OWNER) {
      throw new AppError('Cannot delete owner', 403);
    }

    const userData = { email: user.email, name: user.name, role: user.role };
    await user.destroy();

    await this.createAuditLog(
      adminUserId || userId,
      ACTIONS.DELETE,
      ENTITY_TYPES.USER,
      userId,
      userData
    );

    return { message: 'Manager deleted successfully' };
  }

  async refresh(refreshToken) {
    let decoded;
    try {
      decoded = verifyToken(refreshToken);
    } catch (error) {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    if (decoded.type !== 'refresh') {
      throw new AppError('Invalid token type', 401);
    }

    const user = await User.scope('all').findByPk(decoded.id, {
      attributes: { exclude: ['password'] }
    });

    if (!user || user.token_version !== decoded.token_version) {
      throw new AppError('Token revoked. Please login again.', 401);
    }

    if (!user.is_active) {
      throw new AppError('Account is deactivated', 401);
    }

    const token = generateToken(user.id, user.role, user.token_version);
    const newRefreshToken = generateRefreshToken(user.id, user.token_version);

    return {
      user: user.toJSON(),
      token,
      refreshToken: newRefreshToken
    };
  }

  async logout(userId) {
    const user = await User.scope('all').findByPk(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    await user.increment('token_version', { by: 1 });
    return { message: 'Logged out successfully' };
  }
}

module.exports = new AuthService();
