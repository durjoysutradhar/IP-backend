/**
 * Analytics Controller
 * Handles student behavioral analytics and statistics
 */

const { BorrowedBook, Book, sequelize } = require('../models');
const { Op } = require('sequelize');

/**
 * Get student analytics
 * GET /api/analytics/student
 */
const getStudentAnalytics = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Get all borrow records for the student
    const borrowRecords = await BorrowedBook.findAll({
      where: { user_id: userId },
      attributes: [
        'id',
        'issue_date',
        'due_date',
        'return_date',
        'status'
      ]
    });

    // 1. Total Borrowed (All Time)
    const totalBorrowed = borrowRecords.length;

    // 2. Calculate On-Time Return % and Late Returns
    const returnedBooks = borrowRecords.filter(record => 
      record.return_date !== null
    );

    const onTimeReturns = returnedBooks.filter(record => {
      const returnDate = new Date(record.return_date);
      const dueDate = new Date(record.due_date);
      return returnDate <= dueDate;
    }).length;

    const lateReturns = returnedBooks.length - onTimeReturns;

    // Lost records may transition to "closed" after fine settlement; include both.
    const lostBooks = borrowRecords.filter(
      record => ['lost', 'closed'].includes(record.status)
    ).length;

    // Calculate on-time percentage
    const onTimeRate = returnedBooks.length > 0 
      ? Math.round((onTimeReturns / returnedBooks.length) * 100) 
      : 0;

    // 3. Return Performance Badge
    let badge = '';
    if (onTimeRate >= 90) {
      badge = 'Excellent Return Record';
    } else if (onTimeRate >= 70) {
      badge = 'Good Return Record';
    } else {
      badge = 'Needs Improvement';
    }

    // 4. Monthly Borrow Trend (Last 6 Months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    
    // Get borrows from last 6 months
    const recentBorrows = await BorrowedBook.findAll({
      where: {
        user_id: userId,
        issue_date: {
          [Op.gte]: sixMonthsAgo
        }
      },
      attributes: [
        [sequelize.fn('DATE_FORMAT', sequelize.col('issue_date'), '%Y-%m'), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'total']
      ],
      group: [sequelize.fn('DATE_FORMAT', sequelize.col('issue_date'), '%Y-%m')],
      order: [[sequelize.fn('DATE_FORMAT', sequelize.col('issue_date'), '%Y-%m'), 'ASC']],
      raw: true
    });

    // Format trend data
    const borrowTrend = recentBorrows.map(record => ({
      month: record.month,
      total: parseInt(record.total)
    }));

    // Send response
    res.json({
      success: true,
      data: {
        totalBorrowed,
        onTimeRate,
        lateReturns,
        lostBooks,
        badge,
        borrowTrend
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getStudentAnalytics
};
