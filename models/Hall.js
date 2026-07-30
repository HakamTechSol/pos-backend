const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Hall = sequelize.define('Property', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  owner_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE'
  },
  manager_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE'
  },
  name: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  property_type: {
    type: DataTypes.ENUM('hall', 'banquet', 'marquee'),
    allowNull: false,
    field: 'property_type'
  },
  address: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  type: {
    type: DataTypes.VIRTUAL,
    get() {
      return this.getDataValue('property_type');
    },
    set(value) {
      this.setDataValue('property_type', value);
    }
  },
  location: {
    type: DataTypes.VIRTUAL,
    get() {
      return this.getDataValue('address');
    },
    set(value) {
      this.setDataValue('address', value);
    }
  },
  capacity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 500
  },
  rent_amount: {
    type: DataTypes.DECIMAL(12, 2),
    field: 'rent_amount',
    defaultValue: 0.00
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  rent: {
    type: DataTypes.VIRTUAL,
    get() {
      return this.getDataValue('rent_amount');
    },
    set(value) {
      this.setDataValue('rent_amount', value);
    }
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'properties',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
  paranoid: true,
  deletedAt: 'deleted_at',
  indexes: [
    {
      unique: true,
      fields: ['owner_id', 'name']
    },
    {
      fields: ['owner_id']
    },
    {
      fields: ['manager_id']
    },
    {
      fields: ['is_active']
    },
    {
      fields: ['property_type']
    }
  ]
});

Object.defineProperties(Hall.prototype, {
  property_type: {
    get() {
      return this.getDataValue('property_type');
    },
    set(value) {
      this.setDataValue('property_type', value);
    }
  },
  address: {
    get() {
      return this.getDataValue('address');
    },
    set(value) {
      this.setDataValue('address', value);
    }
  },
  location: {
    get() {
      return this.getDataValue('address');
    },
    set(value) {
      this.setDataValue('address', value);
    }
  },
  rent_amount: {
    get() {
      return this.getDataValue('rent_amount');
    },
    set(value) {
      this.setDataValue('rent_amount', value);
    }
  },
  type: {
    get() {
      return this.getDataValue('property_type');
    },
    set(value) {
      this.setDataValue('property_type', value);
    }
  },
  rent: {
    get() {
      return this.getDataValue('rent_amount');
    },
    set(value) {
      this.setDataValue('rent_amount', value);
    }
  }
});

module.exports = Hall;
