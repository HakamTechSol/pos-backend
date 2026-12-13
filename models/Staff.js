const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');
const { STAFF_TYPES } = require('../utils/constants');
const bcrypt = require('bcryptjs');

const Staff = sequelize.define('Staff', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'owner_id',
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  assigned_hall_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'property_id',
    references: {
      model: 'properties',
      key: 'id'
    },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
  },
  age: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  cnic: {
    type: DataTypes.STRING(30),
    allowNull: false,
    unique: true
  },
  photo: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  joining_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: true,
    unique: true
  },
  phone: {
    type: DataTypes.STRING(30),
    allowNull: false
  },
  password: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  salary: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  },
  staff_type: {
    type: DataTypes.ENUM(...Object.values(STAFF_TYPES)),
    allowNull: false
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    allowNull: false,
    defaultValue: 'active'
  },
  deletedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'deleted_at'
  }
}, {
  tableName: 'staff',
  paranoid: true,
  deletedAt: 'deleted_at',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  hooks: {
    beforeCreate: async (staff) => {
      if (staff.password) {
        const salt = await bcrypt.genSalt(10);
        staff.password = await bcrypt.hash(staff.password, salt);
      }
    },
    beforeUpdate: async (staff) => {
      if (staff.changed('password')) {
        const salt = await bcrypt.genSalt(10);
        staff.password = await bcrypt.hash(staff.password, salt);
      }
    }
  },
  indexes: [
    { fields: ['owner_id'] },
    { fields: ['property_id'] },
    { fields: ['staff_type'] },
    { unique: true, fields: ['cnic'] }
  ]
});

Object.defineProperties(Staff.prototype, {
  full_name: {
    get() {
      return this.getDataValue('name');
    },
    set(value) {
      this.setDataValue('name', value);
    }
  },
  name: {
    get() {
      return this.getDataValue('name');
    },
    set(value) {
      this.setDataValue('name', value);
    }
  },
  property_id: {
    get() {
      return this.getDataValue('assigned_hall_id');
    },
    set(value) {
      this.setDataValue('assigned_hall_id', value);
    }
  },
  propertyId: {
    get() {
      return this.getDataValue('assigned_hall_id');
    },
    set(value) {
      this.setDataValue('assigned_hall_id', value);
    }
  },
  assigned_hall_id: {
    get() {
      return this.getDataValue('assigned_hall_id');
    },
    set(value) {
      this.setDataValue('assigned_hall_id', value);
    }
  },
  owner_id: {
    get() {
      return this.getDataValue('created_by');
    },
    set(value) {
      this.setDataValue('created_by', value);
    }
  }
});

module.exports = Staff;
