/**
 * FinePayment Model
 * Tracks all fine payments and transactions
 */

const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const FinePayment = sequelize.define('FinePayment', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  borrow_id: {
    type: DataTypes.INTEGER,
    allowNull: true,
    references: {
      model: 'borrowed_books',
      key: 'id'
    }
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    validate: {
      min: 0
    }
  },
  fine_reason: {
    type: DataTypes.ENUM('overdue', 'lost_book', 'damaged_book'),
    allowNull: false,
    defaultValue: 'overdue'
  },
  transaction_id: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true
  },
  payment_status: {
    type: DataTypes.ENUM('pending', 'verification_pending', 'paid', 'rejected', 'cancelled'),
    allowNull: false,
    defaultValue: 'pending'
  },
  payment_date: {
    type: DataTypes.DATE,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'fine_payments',
  timestamps: true,
  underscored: true
});

module.exports = FinePayment;
