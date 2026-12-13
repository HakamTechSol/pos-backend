const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Booking = sequelize.define('Booking', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  hall_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'property_id',
    references: {
      model: 'properties',
      key: 'id'
    },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE'
  },
  customer_name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  host_name: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  event_date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  event_type: {
    type: DataTypes.ENUM('day', 'night'),
    allowNull: true
  },
  event_time: {
    type: DataTypes.TIME,
    allowNull: true
  },
  event_start_time: {
    type: DataTypes.TIME,
    allowNull: false
  },
  event_end_time: {
    type: DataTypes.TIME,
    allowNull: false
  },
  guest_count: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  status: {
    type: DataTypes.ENUM('pending', 'confirmed', 'completed', 'cancelled'),
    defaultValue: 'pending'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  total_amount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  advance_amount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  remaining_amount: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0.00
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE'
  }
}, {
  tableName: 'bookings',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  paranoid: true,
  deletedAt: 'deleted_at',
  indexes: [
    {
      unique: true,
      fields: ['property_id', 'event_date']
    },
    {
      fields: ['property_id']
    },
    {
      fields: ['event_date']
    },
    {
      fields: ['status']
    },
    {
      fields: ['created_by']
    }
  ]
});

Object.defineProperty(Booking.prototype, 'property_id', {
  get() {
    return this.getDataValue('hall_id');
  },
  set(value) {
    this.setDataValue('hall_id', value);
  }
});

Object.defineProperty(Booking.prototype, 'hall_id', {
  get() {
    return this.getDataValue('hall_id');
  },
  set(value) {
    this.setDataValue('hall_id', value);
  }
});

module.exports = Booking;
