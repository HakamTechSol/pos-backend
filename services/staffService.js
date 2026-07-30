const { Staff, Hall, User, AuditLog } = require('../models');
const AppError = require('../utils/AppError');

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

  async getAllStaff(ownerId, options = {}) {
    const { assigned_hall_id, staff_type } = options;
    const where = {};
    const hallWhere = { owner_id: ownerId };

    if (assigned_hall_id) {
      where.assigned_hall_id = assigned_hall_id;
    }

    if (staff_type) {
      where.staff_type = staff_type;
    }

    return Staff.findAll({
      where,
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'name'],
          where: hallWhere,
          required: false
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

  async getStaffById(staffId, ownerId) {
    const staff = await Staff.findOne({
      where: {
        id: staffId,
        created_by: ownerId
      },
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'name', 'owner_id'],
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

    return staff;
  }

  async createStaff(data, ownerId) {
    if (data.assigned_hall_id) {
      const hall = await Hall.findOne({
        where: {
          id: data.assigned_hall_id,
          owner_id: ownerId
        }
      });

      if (!hall) {
        throw new AppError('Assigned hall not found', 404);
      }
    }

    const staff = await Staff.create({
      ...data,
      assigned_hall_id: data.assigned_hall_id || null,
      created_by: ownerId
    });

    await this.createAuditLog(ownerId, 'create', staff.id, {
      name: staff.name,
      staff_type: staff.staff_type,
      assigned_hall_id: staff.assigned_hall_id
    });

    return staff;
  }

  async updateStaff(staffId, data, ownerId) {
    const staff = await Staff.findOne({
      where: {
        id: staffId,
        created_by: ownerId
      },
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (data.assigned_hall_id) {
      const hall = await Hall.findOne({
        where: {
          id: data.assigned_hall_id,
          owner_id: ownerId
        }
      });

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
    if (updateData.assigned_hall_id === '') updateData.assigned_hall_id = null;
    if (!updateData.password) delete updateData.password;

    await staff.update({
      ...updateData,
      assigned_hall_id: updateData.assigned_hall_id ?? staff.assigned_hall_id
    });

    await this.createAuditLog(ownerId, 'update', staff.id, {
      ...updateData,
      assigned_hall_id: updateData.assigned_hall_id ?? null
    }, oldValue);

    return staff;
  }

  async deleteStaff(staffId, ownerId) {
    const staff = await Staff.findOne({
      where: { id: staffId },
      include: [
        {
          model: Hall,
          as: 'assignedHall',
          attributes: ['id', 'owner_id'],
          required: false
        }
      ]
    });

    if (!staff) {
      throw new AppError('Staff member not found', 404);
    }

    if (staff.assignedHall && staff.assignedHall.owner_id !== ownerId) {
      throw new AppError('Not authorized to delete this staff member', 403);
    }

    const oldValue = {
      name: staff.name,
      staff_type: staff.staff_type,
      assigned_hall_id: staff.assigned_hall_id
    };

    await staff.destroy();
    await this.createAuditLog(ownerId, 'delete', staffId, null, oldValue);

    return { message: 'Staff deleted successfully' };
  }
}

module.exports = new StaffService();
