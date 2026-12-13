const { Staff, Hall, User, AuditLog } = require('../models');
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const { ROLES, isOwnerOrAdmin, getDataScope } = require('../utils/constants');

class StaffService {
  async createAuditLog(userId, action, entityId, newValue = null, oldValue = null) {
    try {
      await AuditLog.create({
        user_id: userId,
        action,
        entity_type: 'staff',
        entity_id: String(entityId),
        old_value: oldValue,
        new_value: newValue
      });
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  // Tenant scoping for a single staff record.
  // Admin is unscoped. Owner may only access staff on halls they own.
  // Manager may only access staff on halls assigned to them (owner-equivalent).
  canAccessStaff(role, userId, staff) {
    if (role === ROLES.ADMIN) return true;
    const hall = staff && staff.assignedHall;
    if (!hall) return false;
    if (role === ROLES.OWNER) return hall.owner_id === userId;
    if (role === ROLES.MANAGER) return hall.manager_id === userId;
    return false;
  }

  // Hall must belong to the requester's tenant before staff can be assigned to it.
  // Admin: any hall. Owner: own halls. Manager: halls they manage.
  async getAssignableHall(hallId, userId, role) {
    const where = role === ROLES.ADMIN
      ? { id: hallId }
      : role === ROLES.MANAGER
        ? { id: hallId, manager_id: userId }
        : { id: hallId, owner_id: userId };
    return Hall.findOne({ where });
  }

  async getAllStaff(userId, role, options = {}) {
    const { assigned_hall_id, staff_type, includeDeleted } = options;
    const where = {};
    const scope = getDataScope({ id: userId, role });
    const hasHallScope = Object.keys(scope).length > 0;

    if (assigned_hall_id) {
      where.assigned_hall_id = assigned_hall_id;
    }

    if (staff_type) {
      where.staff_type = staff_type;
    }

    const showDeletedOnly = String(includeDeleted) === 'true' && isOwnerOrAdmin(role);
    if (showDeletedOnly) {
      where.deleted_at = { [Op.ne]: null };
    } else {
      where.deleted_at = null;
    }

    return Staff.findAll({
      where,
      paranoid: !showDeletedOnly,
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'name'],
          where: hasHallScope ? scope : undefined,
          required: hasHallScope
        },
        {
          model: User,
          as: 'createdBy',
          attributes: ['id', 'name', 'email']
        }
      ],
      order: [['created_at', 'DESC']]
    });
  }

  async getStaffById(staffId, userId, role) {
    const where = { id: staffId };
    if (role !== ROLES.ADMIN) {
      where.deleted_at = null;
    }

    const staff = await Staff.findOne({
      where,
      paranoid: false,
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'name', 'owner_id', 'manager_id'],
          required: false
        },
        {
          model: User,
          as: 'createdBy',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (!this.canAccessStaff(role, userId, staff)) {
      throw new AppError('Not authorized to access this staff member', 403);
    }

    return staff;
  }

  async createStaff(data, userId, role) {
    if (data.assigned_hall_id) {
      const hall = await this.getAssignableHall(data.assigned_hall_id, userId, role);

      if (!hall) {
        throw new AppError('Assigned hall not found', 404);
      }
    }

    const staff = await Staff.create({
      ...data,
      password: data.password || 'STAFF_NO_LOGIN_' + Date.now(),
      assigned_hall_id: data.assigned_hall_id || null,
      created_by: userId
    });

    await this.createAuditLog(userId, 'create', staff.id, {
      name: staff.name,
      staff_type: staff.staff_type,
      assigned_hall_id: staff.assigned_hall_id
    });

    return staff;
  }

  async updateStaff(staffId, data, userId, role) {
    const staff = await Staff.findOne({
      where: { id: staffId, deleted_at: null },
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id', 'manager_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (!this.canAccessStaff(role, userId, staff)) {
      throw new AppError('Not authorized to update this staff member', 403);
    }

    if (data.assigned_hall_id) {
      const hall = await this.getAssignableHall(data.assigned_hall_id, userId, role);

      if (!hall) {
        throw new AppError('Assigned hall not found', 404);
      }
    }

    const oldValue = {
      name: staff.name,
      age: staff.age,
      cnic: staff.cnic,
      photo: staff.photo,
      joining_date: staff.joining_date,
      email: staff.email,
      phone: staff.phone,
      salary: staff.salary,
      staff_type: staff.staff_type,
      assigned_hall_id: staff.assigned_hall_id
    };

    const updateData = { ...data };
    delete updateData.password;
    if (updateData.assigned_hall_id === '') updateData.assigned_hall_id = null;

    await staff.update({
      ...updateData,
      assigned_hall_id: updateData.assigned_hall_id ?? staff.assigned_hall_id
    });

    await this.createAuditLog(userId, 'update', staff.id, {
      ...updateData,
      assigned_hall_id: updateData.assigned_hall_id ?? null
    }, oldValue);

    return staff;
  }

  async toggleStaffStatus(staffId, userId, role) {
    const staff = await Staff.findOne({
      where: { id: staffId, deleted_at: null },
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id', 'manager_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (!this.canAccessStaff(role, userId, staff)) {
      throw new AppError('Not authorized to update this staff member', 403);
    }

    const nextStatus = staff.status === 'active' ? 'inactive' : 'active';
    await staff.update({ status: nextStatus });

    await this.createAuditLog(userId, 'toggle_status', staff.id, { now_status: nextStatus });

    return staff;
  }

  async deleteStaff(staffId, userId, role) {
    const staff = await Staff.findOne({
      where: { id: staffId },
      paranoid: false,
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id', 'manager_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (!this.canAccessStaff(role, userId, staff)) {
      throw new AppError('Not authorized to delete this staff member', 403);
    }

    const oldValue = {
      name: staff.name,
      staff_type: staff.staff_type,
      assigned_hall_id: staff.assigned_hall_id
    };

    await staff.destroy();
    await this.createAuditLog(userId, 'delete', staffId, null, oldValue);

    return { message: 'Staff deleted successfully' };
  }

  async restoreStaff(staffId, userId, role) {
    const staff = await Staff.findOne({
      where: { id: staffId },
      paranoid: false,
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id', 'manager_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (!this.canAccessStaff(role, userId, staff)) {
      throw new AppError('Not authorized to restore this staff member', 403);
    }

    if (!staff.deleted_at) {
      throw new AppError('Staff member is not deleted', 400);
    }

    await Staff.restore({ where: { id: staffId }, paranoid: false });
    await staff.reload();
    await this.createAuditLog(userId, 'restore', staffId, { restored: true });

    return staff;
  }
}

module.exports = new StaffService();
