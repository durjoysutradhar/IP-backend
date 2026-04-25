/**
 * Report Controller
 * Handles report generation for admin dashboard
 */

const { Book, BorrowedBook, User, Category, FinePayment, sequelize } = require('../models');
const { Op } = require('sequelize');
const { getOverdueInfo } = require('../utils/fine.util');

/**
 * Get most borrowed books
 * GET /api/reports/most-borrowed-books
 */
const getMostBorrowedBooks = async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;

    const books = await Book.findAll({
      attributes: {
        include: [
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM borrowed_books
              WHERE borrowed_books.book_id = Book.id
            )`),
            'borrow_count'
          ]
        ]
      },
      include: [{
        model: Category,
        as: 'category',
        attributes: ['id', 'name']
      }],
      order: [[sequelize.literal('borrow_count'), 'DESC']],
      limit: parseInt(limit)
    });

    res.json({
      success: true,
      data: books
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get most active students
 * GET /api/reports/most-active-students
 */
const getMostActiveStudents = async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;

    const students = await User.findAll({
      where: { role: 'student' },
      attributes: {
        include: [
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM borrowed_books
              WHERE borrowed_books.user_id = User.id
            )`),
            'borrow_count'
          ]
        ],
        exclude: ['password']
      },
      order: [[sequelize.literal('borrow_count'), 'DESC']],
      limit: parseInt(limit),
      having: sequelize.literal('borrow_count > 0')
    });

    res.json({
      success: true,
      data: students
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get overdue statistics
 * GET /api/reports/overdue-statistics
 */
const getOverdueStatistics = async (req, res, next) => {
  try {
    const now = new Date();

    // Total overdue books
    const totalOverdue = await BorrowedBook.count({
      where: {
        status: 'overdue',
        return_date: null
      }
    });

    // Overdue books with details
    const overdueBooks = await BorrowedBook.findAll({
      where: {
        status: 'overdue',
        return_date: null
      },
      include: [
        {
          model: Book,
          as: 'book',
          attributes: ['id', 'title', 'author']
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'department']
        },
        {
          model: FinePayment,
          as: 'finePayments',
          attributes: ['id', 'amount', 'fine_reason', 'payment_status', 'created_at'],
          required: false,
          where: {
            fine_reason: 'overdue',
            payment_status: {
              [Op.notIn]: ['cancelled', 'rejected']
            }
          }
        }
      ],
      order: [['due_date', 'ASC']]
    });

    // Align with fine management/student portal values by preferring fine records.
    let totalFines = 0;

    const overdueWithFines = overdueBooks.map(borrow => {
      const borrowObj = borrow.toJSON();
      const overdueInfo = getOverdueInfo(borrow.due_date, null, borrow.issue_date);

      const currentFine = Number(overdueInfo.fine) || 0;

      totalFines += currentFine;
      
      return {
        ...borrowObj,
        daysOverdue: overdueInfo.daysOverdue,
        currentFine
      };
    });

    // Books that are about to become overdue (next 3 days)
    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

    const dueSoon = await BorrowedBook.count({
      where: {
        status: 'issued',
        due_date: {
          [Op.between]: [now, threeDaysFromNow]
        }
      }
    });

    res.json({
      success: true,
      data: {
        totalOverdue,
        totalOutstandingFines: totalFines.toFixed(2),
        dueSoon,
        overdueBooks: overdueWithFines
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get general statistics
 * GET /api/reports/statistics
 */
const getGeneralStatistics = async (req, res, next) => {
  try {
    // Total counts
    const totalBooks = await Book.count();
    const totalUsers = await User.count({ where: { role: 'student' } });
    const totalCategories = await Category.count();
    
    // Available books
    const availableBooks = await Book.sum('available_copies');
    
    // Currently issued books
    const currentlyIssued = await BorrowedBook.count({
      where: {
        status: {
          [Op.in]: ['issued', 'overdue']
        }
      }
    });

    // Total borrows (all time)
    const totalBorrows = await BorrowedBook.count();

    // This month's borrows
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const monthlyBorrows = await BorrowedBook.count({
      where: {
        issue_date: {
          [Op.gte]: startOfMonth
        }
      }
    });

    // Overdue count
    const overdueCount = await BorrowedBook.count({
      where: {
        status: 'overdue'
      }
    });

    // Category-wise book distribution
    const booksByCategory = await Category.findAll({
      attributes: [
        'id',
        'name',
        [sequelize.fn('COUNT', sequelize.col('books.id')), 'book_count']
      ],
      include: [{
        model: Book,
        as: 'books',
        attributes: []
      }],
      group: ['Category.id'],
      order: [[sequelize.literal('book_count'), 'DESC']]
    });

    res.json({
      success: true,
      data: {
        overview: {
          totalBooks,
          availableBooks: availableBooks || 0,
          totalUsers,
          totalCategories,
          currentlyIssued,
          totalBorrows,
          monthlyBorrows,
          overdueCount
        },
        booksByCategory
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get borrowing trends (last 6 months)
 * GET /api/reports/borrowing-trends
 */
const getBorrowingTrends = async (req, res, next) => {
  try {
    const months = 6;
    const trends = [];

    for (let i = months - 1; i >= 0; i--) {
      const date = new Date();
      date.setMonth(date.getMonth() - i);
      const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
      const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);

      const count = await BorrowedBook.count({
        where: {
          issue_date: {
            [Op.between]: [monthStart, monthEnd]
          }
        }
      });

      trends.push({
        month: monthStart.toLocaleString('default', { month: 'short', year: 'numeric' }),
        borrows: count
      });
    }

    res.json({
      success: true,
      data: trends
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMostBorrowedBooks,
  getMostActiveStudents,
  getOverdueStatistics,
  getGeneralStatistics,
  getBorrowingTrends
};
