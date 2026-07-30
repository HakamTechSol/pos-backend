const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const BookingItem = sequelize.define('BookingItem', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  booking_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'bookings',
      key: 'id'
    },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  item_name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  item_type: {
    type: DataTypes.ENUM('venue_rent', 'guest_count', 'entry_package', 'stage_decoration', 'sound_system', 'catering', 'custom'),
    allowNull: false
  },
  quantity: {
    type: DataTypes.INTEGER,
    defaultValue: 1
  },
  unit_price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  total_price: {
    type: DataTypes.DECIMAL(12, 2),
    allowNull: false
  }
}, {
  tableName: 'booking_items',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  paranoid: true,
  deletedAt: 'deleted_at',
  indexes: [
    { fields: ['booking_id'] },
    { fields: ['item_type'] }
  ]
});

module.exports = BookingItem;
