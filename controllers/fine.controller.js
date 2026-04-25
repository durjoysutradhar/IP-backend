/**
 * Fine Controller
 * Handle fine calculations, payments, and management
 */

const { User, BorrowedBook, FinePayment, Book } = require('../models');
const { getOverdueInfo, calculateFine } = require('../utils/fine.util');
const { v4: uuidv4 } = require('uuid');
const sequelize = require('../config/database');
const { Op } = require('sequelize');

const syncOverdueFines = async ({ userId = null } = {}) => {
  const borrowWhere = {
    status: ['issued', 'overdue'],
    return_date: null
  };

  if (userId) {
    borrowWhere.user_id = userId;
  }

  const activeBorrows = await BorrowedBook.findAll({
    where: borrowWhere,
    include: [
      {
        model: Book,
        as: 'book',
        attributes: ['id', 'title']
      }
    ]
  });

  for (const borrow of activeBorrows) {
    const overdueInfo = getOverdueInfo(borrow.due_date, null, borrow.issue_date);

    if (overdueInfo.status !== 'overdue' || overdueInfo.fine <= 0) {
      continue;
    }

    const fineAmount = Number(overdueInfo.fine) || 0;

    const existingFine = await FinePayment.findOne({
      where: {
        borrow_id: borrow.id,
        fine_reason: 'overdue',
        payment_status: {
          [Op.in]: ['pending', 'rejected']
        }
      }
    });

    if (!existingFine) {
      await FinePayment.create({
        user_id: borrow.user_id,
        borrow_id: borrow.id,
        amount: fineAmount,
        fine_reason: 'overdue',
        payment_status: 'pending',
        notes: `Overdue fine for "${borrow.book?.title || 'Unknown Book'}" - ${overdueInfo.daysLate} days late`
      });
    } else if (Number(existingFine.amount) !== fineAmount) {
      existingFine.amount = fineAmount;
      await existingFine.save();
    }

    if (borrow.status !== 'overdue') {
      borrow.status = 'overdue';
      await borrow.save();
    }
  }
};

// @desc   Get current fines for authenticated user
// @route  GET /api/fine/my-fines
// @access Private (Student & Admin)
exports.getMyFines = async (req, res) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;

    // Students can only see their own fines
    // Admins can see specific user's fines if specified in query
    let whereCondition = { user_id: userId };
    
    if (userRole === 'admin' && req.query.userId) {
      whereCondition = { user_id: req.query.userId };
    }

    // Step 1: Sync pending overdue fines with current calculation policy.
    await syncOverdueFines({ userId: whereCondition.user_id });

    // Step 2: Fetch all fines for the user
    const finePayments = await FinePayment.findAll({
      where: whereCondition,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        },
        {
          model: BorrowedBook,
          as: 'borrowedBook',
          attributes: ['id', 'issue_date', 'due_date', 'return_date', 'status'],
          include: [
            {
              model: Book,
              as: 'book',
              attributes: ['id', 'title', 'author', 'isbn']
            }
          ]
        }
      ],
      order: [['created_at', 'DESC']]
    });

    res.json({
      success: true,
      count: finePayments.length,
      data: finePayments
    });
  } catch (error) {
    console.error('Error fetching fines:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching fines',
      error: error.message
    });
  }
};

// @desc   Pay a fine (submit transaction ID)
// @route  POST /api/fine/:id/pay
// @access Private (Student & Admin)
exports.payFine = async (req, res) => {
  try {
    const { id } = req.params;
    const { transactionId } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Validate transaction ID
    if (!transactionId || transactionId.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Transaction ID is required'
      });
    }

    const fine = await FinePayment.findByPk(id);
    if (!fine) {
      return res.status(404).json({
        success: false,
        message: 'Fine record not found'
      });
    }

    // Check authorization - student can only pay own fines
    if (userRole === 'student' && fine.user_id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'You can only pay your own fines'
      });
    }

    // Check if already paid or verification pending
    if (fine.payment_status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'This fine has already been paid'
      });
    }

    if (fine.payment_status === 'verification_pending') {
      return res.status(400).json({
        success: false,
        message: 'This fine is pending admin verification'
      });
    }

    if (fine.payment_status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'This fine has been cancelled'
      });
    }

    // Update fine with transaction details
    // Set status to verification_pending - NOT directly to paid
    fine.transaction_id = transactionId;
    fine.payment_status = 'verification_pending';
    // Do NOT set payment_date yet - wait for admin approval
    await fine.save();

    res.json({
      success: true,
      message: 'Payment submitted for verification. Please wait for admin approval.',
      data: fine
    });
  } catch (error) {
    console.error('Error paying fine:', error);
    
    // Handle unique constraint error for transaction_id
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({
        success: false,
        message: 'This transaction ID has already been used. Please provide a different transaction ID.'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Error processing fine payment',
      error: error.message
    });
  }
};

// @desc   Record a new fine (admin only - for lost/damaged books)
// @route  POST /api/fine
// @access Private (Admin Only)
exports.recordFine = async (req, res) => {
  try {
    const { userId, borrowId, amount, fineReason, notes } = req.body;

    // Validate required fields
    if (!userId || !amount || !fineReason) {
      return res.status(400).json({
        success: false,
        message: 'userId, amount, and fineReason are required'
      });
    }

    // Validate fineReason enum
    const validReasons = ['overdue', 'lost_book', 'damaged_book'];
    if (!validReasons.includes(fineReason)) {
      return res.status(400).json({
        success: false,
        message: `fineReason must be one of: ${validReasons.join(', ')}`
      });
    }

    // Verify user exists
    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Verify borrow record exists if provided
    if (borrowId) {
      const borrow = await BorrowedBook.findByPk(borrowId);
      if (!borrow) {
        return res.status(404).json({
          success: false,
          message: 'Borrowed book record not found'
        });
      }
    }

    // Create fine payment record
    const fine = await FinePayment.create({
      user_id: userId,
      borrow_id: borrowId || null,
      amount: parseFloat(amount),
      fine_reason: fineReason,
      transaction_id: null, // Will be filled when student pays
      payment_status: 'pending',
      payment_date: null,
      notes: notes || null
    });

    res.status(201).json({
      success: true,
      message: 'Fine recorded successfully',
      data: fine
    });
  } catch (error) {
    console.error('Error recording fine:', error);
    res.status(500).json({
      success: false,
      message: 'Error recording fine',
      error: error.message
    });
  }
};

// @desc   Get overdue fines for a specific borrow record
// @route  GET /api/fine/overdue/:borrowId
// @access Private (Student & Admin)
exports.getOverdueForBorrow = async (req, res) => {
  try {
    const { borrowId } = req.params;

    const borrow = await BorrowedBook.findByPk(borrowId, {
      include: [
        {
          model: Book,
          as: 'book',
          attributes: ['id', 'title', 'author']
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    if (!borrow) {
      return res.status(404).json({
        success: false,
        message: 'Borrowed book record not found'
      });
    }

    // Calculate overdue info
    const overdueInfo = getOverdueInfo(borrow.due_date, borrow.return_date, borrow.issue_date);

    res.json({
      success: true,
      data: {
        borrowRecord: borrow,
        overdueInfo: overdueInfo,
        fineAmount: calculateFine(borrow.due_date, borrow.return_date, borrow.issue_date)
      }
    });
  } catch (error) {
    console.error('Error calculating overdue:', error);
    res.status(500).json({
      success: false,
      message: 'Error calculating overdue fine',
      error: error.message
    });
  }
};

// @desc   Get fine statistics and summary
// @route  GET /api/fine/stats
// @access Private (Admin)
exports.getFineStats = async (req, res) => {
  try {
    await syncOverdueFines();

    // Total unpaid fines amount
    const unpaidFines = await FinePayment.findAll({
      where: { payment_status: 'pending' },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('amount')), 'total']
      ],
      raw: true
    });

    // Total paid fines amount
    const paidFines = await FinePayment.findAll({
      where: { payment_status: 'paid' },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('amount')), 'total']
      ],
      raw: true
    });

    // Count by fine reason
    const finesByReason = await FinePayment.findAll({
      attributes: [
        'fine_reason',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'total']
      ],
      group: ['fine_reason'],
      raw: true
    });

    // Count by payment status
    const byPaymentStatus = await FinePayment.findAll({
      attributes: [
        'payment_status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'total']
      ],
      group: ['payment_status'],
      raw: true
    });

    // Students with most fines (2-step query to stay compatible with strict SQL group rules)
    const topFineStudentAgg = await FinePayment.findAll({
      attributes: [
        'user_id',
        [sequelize.fn('COUNT', sequelize.col('id')), 'fineCount'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'totalAmount']
      ],
      group: ['user_id'],
      order: [[sequelize.literal('totalAmount'), 'DESC']],
      limit: 10,
      raw: true
    });

    const topUserIds = topFineStudentAgg.map((item) => item.user_id).filter(Boolean);
    const users = topUserIds.length
      ? await User.findAll({
          where: { id: topUserIds },
          attributes: ['id', 'name', 'email'],
          raw: true
        })
      : [];

    const userMap = users.reduce((acc, user) => {
      acc[user.id] = user;
      return acc;
    }, {});

    const topFineStudents = topFineStudentAgg.map((item) => ({
      user_id: item.user_id,
      fineCount: Number(item.fineCount || 0),
      totalAmount: Number(item.totalAmount || 0),
      user: userMap[item.user_id] || null
    }));

    res.json({
      success: true,
      data: {
        totalUnpaidAmount: unpaidFines[0]?.total || 0,
        totalPaidAmount: paidFines[0]?.total || 0,
        finesByReason: finesByReason,
        byPaymentStatus: byPaymentStatus,
        topFineStudents: topFineStudents
      }
    });
  } catch (error) {
    console.error('Error fetching fine stats:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching fine statistics',
      error: error.message
    });
  }
};

// @desc   Get all fines (admin only)
// @route  GET /api/fine/admin/all
// @access Private (Admin Only)
exports.getAllFines = async (req, res) => {
  try {
    await syncOverdueFines();

    const { status, reason, page = 1, limit = 20 } = req.query;
    
    let whereCondition = {};
    if (status) whereCondition.payment_status = status;
    if (reason) whereCondition.fine_reason = reason;

    const offset = (page - 1) * limit;

    const { count, rows } = await FinePayment.findAndCountAll({
      where: whereCondition,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email']
        },
        {
          model: BorrowedBook,
          as: 'borrowedBook',
          attributes: ['id', 'issue_date', 'due_date', 'return_date'],
          include: [
            {
              model: Book,
              as: 'book',
              attributes: ['id', 'title', 'author']
            }
          ]
        }
      ],
      order: [['created_at', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      success: true,
      count: count,
      page: parseInt(page),
      pages: Math.ceil(count / limit),
      data: rows
    });
  } catch (error) {
    console.error('Error fetching all fines:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching fines',
      error: error.message
    });
  }
};

// @desc   Cancel a fine (admin only)
// @route  PUT /api/fine/:id/cancel
// @access Private (Admin Only)
exports.cancelFine = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const fine = await FinePayment.findByPk(id);
    if (!fine) {
      return res.status(404).json({
        success: false,
        message: 'Fine not found'
      });
    }

    if (fine.payment_status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel a fine that has already been paid'
      });
    }

    fine.payment_status = 'cancelled';
    fine.notes = (fine.notes ? fine.notes + ' | ' : '') + `Cancelled: ${reason || 'No reason provided'}`;
    await fine.save();

    res.json({
      success: true,
      message: 'Fine cancelled successfully',
      data: fine
    });
  } catch (error) {
    console.error('Error cancelling fine:', error);
    res.status(500).json({
      success: false,
      message: 'Error cancelling fine',
      error: error.message
    });
  }
};

// @desc   Report a book as lost
// @route  POST /api/fine/report-lost/:borrowId
// @access Private (Student & Admin)
exports.reportLost = async (req, res) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { borrowId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    // Find the borrow record
    const borrow = await BorrowedBook.findByPk(borrowId, {
      include: [{
        model: Book,
        as: 'book'
      }],
      transaction
    });

    if (!borrow) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found'
      });
    }

    // Check ownership
    if (userRole === 'student' && borrow.user_id !== userId) {
      await transaction.rollback();
      return res.status(403).json({
        success: false,
        message: 'You can only report your own borrowed books as lost'
      });
    }

    // Only allow if book is currently issued or overdue
    if (!['issued', 'overdue'].includes(borrow.status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot report lost - book status is "${borrow.status}"`
      });
    }

    // Check if lost fine already exists
    const existingLostFine = await FinePayment.findOne({
      where: {
        borrow_id: borrowId,
        fine_reason: 'lost_book'
      },
      transaction
    });

    if (existingLostFine) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Lost book fine already exists for this borrow'
      });
    }

    // Calculate lost book fine (use book price or default 500 Taka)
    const lostBookFine = process.env.LOST_BOOK_FINE || 500;

    // Create fine record
    const fine = await FinePayment.create({
      user_id: borrow.user_id,
      borrow_id: borrow.id,
      amount: lostBookFine,
      fine_reason: 'lost_book',
      payment_status: 'pending',
      notes: `Lost book fine for "${borrow.book?.title}"`
    }, { transaction });

    // Update borrow status
    borrow.status = 'lost';
    await borrow.save({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: 'Book reported as lost. Fine has been recorded.',
      data: {
        borrow: borrow,
        fine: fine
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('Error reporting lost book:', error);
    res.status(500).json({
      success: false,
      message: 'Error reporting lost book',
      error: error.message
    });
  }
};

// @desc   Get active borrows for user (for My Fines page)
// @route  GET /api/fine/my-borrows
// @access Private (Student & Admin)
exports.getMyBorrows = async (req, res) => {
  try {
    const userId = req.user.id;

    const borrows = await BorrowedBook.findAll({
      where: {
        user_id: userId,
        status: ['issued', 'overdue']
      },
      include: [{
        model: Book,
        as: 'book',
        include: [{
          model: require('../models').Category,
          as: 'category'
        }]
      }],
      order: [['created_at', 'DESC']]
    });

    // Add overdue info to each borrow
    const borrowsWithInfo = borrows.map(borrow => {
      const borrowObj = borrow.toJSON();
      const overdueInfo = getOverdueInfo(borrow.due_date, null, borrow.issue_date);
      borrowObj.overdueInfo = overdueInfo;
      return borrowObj;
    });

    res.json({
      success: true,
      count: borrowsWithInfo.length,
      data: borrowsWithInfo
    });
  } catch (error) {
    console.error('Error fetching active borrows:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching active borrows',
      error: error.message
    });
  }
};

// @desc   Approve a fine payment (admin only - verification_pending -> paid)
// @route  PUT /api/fine/:id/approve
// @access Private (Admin Only)
exports.approveFine = async (req, res) => {
  try {
    const { id } = req.params;

    const fine = await FinePayment.findByPk(id);
    if (!fine) {
      return res.status(404).json({
        success: false,
        message: 'Fine record not found'
      });
    }

    // Check if status is verification_pending
    if (fine.payment_status !== 'verification_pending') {
      return res.status(400).json({
        success: false,
        message: `Cannot approve fine with status "${fine.payment_status}". Only "verification_pending" fines can be approved.`
      });
    }

    // Approve: mark as paid and set payment date
    fine.payment_status = 'paid';
    fine.payment_date = new Date();
    await fine.save();

    // Update associated borrow status based on fine reason
    if (fine.borrow_id) {
      const borrow = await BorrowedBook.findByPk(fine.borrow_id);
      if (borrow) {
        if (fine.fine_reason === 'overdue') {
          // Mark as returned when overdue fine is paid
          borrow.status = 'returned';
          borrow.return_date = new Date();
          await borrow.save();

          // Increase available copies
          const book = await Book.findByPk(borrow.book_id);
          if (book) {
            book.available_copies += 1;
            await book.save();
          }
        } else if (fine.fine_reason === 'lost_book') {
          // Mark as closed for lost books
          borrow.status = 'closed';
          await borrow.save();
        }
      }
    }

    res.json({
      success: true,
      message: 'Fine payment approved successfully',
      data: fine
    });
  } catch (error) {
    console.error('Error approving fine:', error);
    res.status(500).json({
      success: false,
      message: 'Error approving fine payment',
      error: error.message
    });
  }
};

// @desc   Reject a fine payment (admin only - verification_pending -> rejected)
// @route  PUT /api/fine/:id/reject
// @access Private (Admin Only)
exports.rejectFine = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const fine = await FinePayment.findByPk(id);
    if (!fine) {
      return res.status(404).json({
        success: false,
        message: 'Fine record not found'
      });
    }

    // Check if status is verification_pending
    if (fine.payment_status !== 'verification_pending') {
      return res.status(400).json({
        success: false,
        message: `Cannot reject fine with status "${fine.payment_status}". Only "verification_pending" fines can be rejected.`
      });
    }

    // Reject: mark as rejected and clear transaction_id so student can resubmit
    fine.payment_status = 'rejected';
    fine.transaction_id = null;  // Clear so student can resubmit with any transaction ID
    fine.notes = reason ? `${fine.notes || ''}\n[Admin Note] ${reason}` : fine.notes;
    await fine.save();

    res.json({
      success: true,
      message: 'Fine payment rejected successfully. Student will need to resubmit.',
      data: fine
    });
  } catch (error) {
    console.error('Error rejecting fine:', error);
    res.status(500).json({
      success: false,
      message: 'Error rejecting fine payment',
      error: error.message
    });
  }
};