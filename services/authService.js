const { User, AuditLog, Staff, Hall } = require('../models');
const { Op } = require('sequelize');
const { generateToken, generateRefreshToken, verifyToken } = require('../utils/helpers');
const AppError = require('../utils/AppError');
const { ROLES, normalizeRole } = require('../utils/constants');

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

  async register(userData, adminUserId = null, ownerId = null) {
    const existingUser = await User.findOne({ where: { email: userData.email } });
    if (existingUser) {
      throw new AppError('Email already registered', 400);
    }

    const role = userData.role || ROLES.MANAGER;
    const creator = adminUserId ? await User.scope('all').findByPk(adminUserId) : null;
    if (!creator) {
      throw new AppError('Authentication required to create user', 401);
    }

    if (role === ROLES.OWNER) {
      if (creator.role !== ROLES.ADMIN) {
        throw new AppError('Only admin can create owner accounts', 403);
      }
    } else if (role === ROLES.ADMIN) {
      if (creator.role !== ROLES.ADMIN) {
        throw new AppError('Only admin can create admin accounts', 403);
      }
    } else {
      if (creator.role !== ROLES.OWNER) {
        throw new AppError('Only owner can create manager accounts', 403);
      }
      ownerId = ownerId || creator.id;
    }

    const safeUserData = { ...userData };
    delete safeUserData.created_by;
    delete safeUserData.owner_id;

    const user = await User.create({
      ...safeUserData,
      role,
      created_by: adminUserId,
      owner_id: ownerId
    });

    await this.createAuditLog(
      adminUserId || user.id,
      ACTIONS.CREATE,
      ENTITY_TYPES.USER,
      user.id,
      { email: user.email, role: user.role, name: user.name, owner_id: ownerId }
    );

    return {
      user: { ...user.toJSON(), role }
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

    const normalizedRole = normalizeRole(user.role);
    if (normalizedRole !== user.role) {
      user.role = normalizedRole;
      await user.save();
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

  async updateProfile(userId, { name, phone }) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (phone !== undefined) updates.phone = phone;

    if (Object.keys(updates).length === 0) {
      return user.toJSON();
    }

    await user.update(updates);

    await this.createAuditLog(
      userId,
      ACTIONS.UPDATE,
      ENTITY_TYPES.USER,
      userId,
      updates
    );

    return user.toJSON();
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

  async getAllUsers(options = {}, currentUserId = null, currentUserRole = null) {
    const { page = 1, limit = 10, role, is_active } = options;
    const offset = (page - 1) * limit;
    const where = {};

    if (role) where.role = role;
    if (is_active !== undefined) where.is_active = is_active === 'true';
    if (currentUserId && currentUserRole === ROLES.OWNER) {
      where.owner_id = currentUserId;
    }

    const { count, rows } = await User.scope('all').findAndCountAll({
      where,
      attributes: { exclude: ['password'] },
      limit: parseInt(limit, 10),
      offset,
      order: [['created_at', 'DESC']]
    });

    const userIds = rows.map((user) => user.id);
    const managedHallCounts = userIds.length
      ? await Hall.findAll({
          where: { manager_id: userIds },
          attributes: ['manager_id', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'managed_properties_count']],
          group: ['manager_id'],
          raw: true
        })
      : [];

    const managedHallMap = new Map(managedHallCounts.map((item) => [Number(item.manager_id), Number(item.managed_properties_count)]));
    const users = rows.map((user) => {
      const value = user.toJSON();
      return {
        ...value,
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

    const requestingUser = adminUserId ? await User.scope('all').findByPk(adminUserId) : null;
    if (!requestingUser) {
      throw new AppError('Authentication required to update user', 401);
    }

    if (requestingUser.role === ROLES.OWNER) {
      if (user.role !== ROLES.MANAGER || user.owner_id !== requestingUser.id) {
        throw new AppError('Owner can only update their own managers', 403);
      }
      if (updateData.role && updateData.role !== user.role) {
        throw new AppError('Only admin can change user roles', 403);
      }
    }

    const safeUpdateData = {
      name: updateData.name,
      email: updateData.email,
      phone: updateData.phone,
      role: updateData.role
    };

    Object.keys(safeUpdateData).forEach((key) => safeUpdateData[key] === undefined && delete safeUpdateData[key]);

    if (requestingUser.role === ROLES.ADMIN && safeUpdateData.role === ROLES.OWNER && user.owner_id) {
      safeUpdateData.owner_id = null;
    }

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

    const requestingUser = adminUserId ? await User.scope('all').findByPk(adminUserId) : null;
    if (!requestingUser) {
      throw new AppError('Authentication required', 401);
    }

    if (requestingUser.role === ROLES.OWNER) {
      if (user.role !== ROLES.MANAGER || user.owner_id !== requestingUser.id) {
        throw new AppError('Owner can only reset passwords of their own managers', 403);
      }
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

    const requestingUser = adminUserId ? await User.scope('all').findByPk(adminUserId) : null;
    if (!requestingUser) {
      throw new AppError('Authentication required', 401);
    }

    if (requestingUser.id === user.id) {
      throw new AppError('Cannot deactivate your own account', 403);
    }

    if (requestingUser.role === ROLES.OWNER) {
      if (user.role !== ROLES.MANAGER || user.owner_id !== requestingUser.id) {
        throw new AppError('Owner can only manage their own managers', 403);
      }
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

    const roleLabel = user.role === ROLES.ADMIN ? 'Admin' : 'User';
    return { message: `${roleLabel} ${nextStatus ? 'activated' : 'deactivated'} successfully` };
  }

  async deleteUser(userId, adminUserId = null) {
    const user = await User.scope('all').findByPk(userId);

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const requestingUser = adminUserId ? await User.scope('all').findByPk(adminUserId) : null;
    if (!requestingUser) {
      throw new AppError('Authentication required', 401);
    }

    if (requestingUser.id === user.id) {
      throw new AppError('Cannot delete your own account', 403);
    }

    if (requestingUser.role === ROLES.OWNER) {
      if (user.role !== ROLES.MANAGER || user.owner_id !== requestingUser.id) {
        throw new AppError('Owner can only delete their own managers', 403);
      }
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

    const roleLabel = user.role === ROLES.ADMIN ? 'Admin' : 'User';
    return { message: `${roleLabel} deleted successfully` };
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

    const normalizedRole = normalizeRole(user.role);
    if (normalizedRole !== user.role) {
      user.role = normalizedRole;
      await user.save();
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
