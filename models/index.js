/**
 * Models Index
 * Initialize all models and define associations
 */

const sequelize = require('../config/database');

// Import models
const User = require('./User.model');
const Category = require('./Category.model');
const Book = require('./Book.model');
const BorrowedBook = require('./BorrowedBook.model');
const Note = require('./Note.model');
const FinePayment = require('./FinePayment');
const Resource = require('./Resource.model');
const Notice = require('./Notice.model');

// Define associations

// Category - Book (One to Many)
Category.hasMany(Book, {
  foreignKey: 'category_id',
  as: 'books',
  onDelete: 'RESTRICT'
});
Book.belongsTo(Category, {
  foreignKey: 'category_id',
  as: 'category'
});

// User - BorrowedBook (One to Many)
User.hasMany(BorrowedBook, {
  foreignKey: 'user_id',
  as: 'borrowedBooks',
  onDelete: 'CASCADE'
});
BorrowedBook.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

// Book - BorrowedBook (One to Many)
Book.hasMany(BorrowedBook, {
  foreignKey: 'book_id',
  as: 'borrowRecords',
  onDelete: 'CASCADE'
});
BorrowedBook.belongsTo(Book, {
  foreignKey: 'book_id',
  as: 'book'
});

// User - Note (One to Many)
User.hasMany(Note, {
  foreignKey: 'user_id',
  as: 'notes',
  onDelete: 'CASCADE'
});
Note.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'uploader'
});

// Book - Note (One to Many)
Book.hasMany(Note, {
  foreignKey: 'book_id',
  as: 'notes',
  onDelete: 'CASCADE'
});
Note.belongsTo(Book, {
  foreignKey: 'book_id',
  as: 'book'
});

// User - FinePayment (One to Many)
User.hasMany(FinePayment, {
  foreignKey: 'user_id',
  as: 'finePayments',
  onDelete: 'CASCADE'
});
FinePayment.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

// BorrowedBook - FinePayment (One to Many)
BorrowedBook.hasMany(FinePayment, {
  foreignKey: 'borrow_id',
  as: 'finePayments',
  onDelete: 'CASCADE'
});
FinePayment.belongsTo(BorrowedBook, {
  foreignKey: 'borrow_id',
  as: 'borrowedBook'
});

// User - Resource (One to Many)
User.hasMany(Resource, {
  foreignKey: 'created_by',
  as: 'uploadedResources',
  onDelete: 'CASCADE'
});
Resource.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'creator'
});

// User - Notice (One to Many)
User.hasMany(Notice, {
  foreignKey: 'created_by',
  as: 'publishedNotices',
  onDelete: 'CASCADE'
});
Notice.belongsTo(User, {
  foreignKey: 'created_by',
  as: 'publisher'
});

module.exports = {
  sequelize,
  User,
  Category,
  Book,
  BorrowedBook,
  Note,
  FinePayment,
  Resource,
  Notice
};
