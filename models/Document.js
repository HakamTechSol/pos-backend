const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Document = sequelize.define('Document', {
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
  document_type: {
    type: DataTypes.ENUM('agreement', 'receipt', 'invoice'),
    allowNull: false
  },
  document_path: {
    type: DataTypes.STRING(500),
    allowNull: false
  }
}, {
  tableName: 'documents',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  paranoid: true,
  deletedAt: 'deleted_at',
  indexes: [
    { fields: ['booking_id'] },
    { fields: ['document_type'] }
  ]
});

module.exports = Document;
