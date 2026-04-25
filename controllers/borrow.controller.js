/**
 * Borrow Controller
 * Handles book borrowing, returning, and renewal operations
 */

const { BorrowedBook, Book, User, Category, FinePayment, sequelize } = require('../models');
const { calculateFine, getOverdueInfo } = require('../utils/fine.util');
const { Op } = require('sequelize');

const getBorrowPolicy = (role) => {
  if (role === 'teacher') {
    return {
      maxAllowedBorrows: 10,
      borrowDurationDays: 60
    };
  }

  return {
    maxAllowedBorrows: 4,
    borrowDurationDays: 30
  };
};

/**
 * Borrow a book
 * POST /api/borrow
 */
const borrowBook = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { book_id } = req.body;
    const user_id = req.user.id;
    const { maxAllowedBorrows, borrowDurationDays } = getBorrowPolicy(req.user.role);

    // Check if book exists and is available
    const book = await Book.findByPk(book_id, { transaction });
    if (!book) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    if (book.available_copies <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Book is not available'
      });
    }

    // Enforce borrow limit
    const activeBorrowCount = await BorrowedBook.count({
      where: {
        user_id,
        status: ['issued', 'overdue', 'return_requested']
      },
      transaction
    });

    if (activeBorrowCount >= maxAllowedBorrows) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Borrow limit reached (${maxAllowedBorrows}). Return a book to borrow more.`
      });
    }

    // Check if user already has this book borrowed
    const existingBorrow = await BorrowedBook.findOne({
      where: {
        user_id,
        book_id,
        status: ['issued', 'overdue']
      },
      transaction
    });

    if (existingBorrow) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'You already have this book borrowed'
      });
    }

    // Create borrow record
    const issueDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + borrowDurationDays);

    const borrowRecord = await BorrowedBook.create({
      user_id,
      book_id,
      issue_date: issueDate,
      due_date: dueDate,
      status: 'issued'
    }, { transaction });

    // Decrease available copies
    book.available_copies -= 1;
    await book.save({ transaction });

    await transaction.commit();

    const borrowWithDetails = await BorrowedBook.findByPk(borrowRecord.id, {
      include: [{
        model: Book,
        as: 'book',
        include: [{
          model: Category,
          as: 'category'
        }]
      }]
    });

    res.status(201).json({
      success: true,
      message: 'Book borrowed successfully',
      data: borrowWithDetails
    });
  } catch (error) {
    await transaction.rollback();
    next(error);
  }
};

/**
 * Return a book
 * PUT /api/borrow/:id/return
 */
const returnBook = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { id } = req.params;
    const user_id = req.user.id;

    // 1️⃣ Validation: Ensure borrow exists and belongs to authenticated student
    const borrowRecord = await BorrowedBook.findOne({
      where: {
        id,
        user_id
      },
      transaction
    });

    if (!borrowRecord) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found'
      });
    }

    // Ensure status is "issued" or "overdue" only
    if (!['issued', 'overdue'].includes(borrowRecord.status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot return book with status: ${borrowRecord.status}`
      });
    }

    // Create a return request for admin approval
    borrowRecord.status = 'return_requested';
    await borrowRecord.save({ transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: 'Return request submitted. Awaiting admin approval.',
      data: {
        borrowRecord
      }
    });
  } catch (error) {
    await transaction.rollback();
    next(error);
  }
};

/**
 * Renew a borrowed book
 * PUT /api/borrow/:id/renew
 */
const renewBook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;
    const maxRenewals = 1;
    const renewalDays = 30;

    const borrowRecord = await BorrowedBook.findOne({
      where: {
        id,
        user_id,
        status: 'issued'
      }
    });

    if (!borrowRecord) {
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found or not eligible for renewal'
      });
    }

    const renewCount = borrowRecord.renewed ? 1 : 0;
    if (renewCount >= maxRenewals) {
      return res.status(400).json({
        success: false,
        message: 'Book can only be renewed once'
      });
    }

    const today = new Date();
    if (today > new Date(borrowRecord.due_date)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot renew overdue book. Please clear overdue first.'
      });
    }

    const newDueDate = new Date(borrowRecord.due_date);
    newDueDate.setDate(newDueDate.getDate() + renewalDays);

    borrowRecord.due_date = newDueDate;
    borrowRecord.renewed = true;
    await borrowRecord.save();

    res.json({
      success: true,
      message: 'Book renewed successfully',
      data: borrowRecord
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get user's borrowing history
 * GET /api/borrow/history
 */
const getBorrowHistory = async (req, res, next) => {
  try {
    const user_id = req.user.id;
    const { page = 1, limit = 10, status = '' } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = { user_id };
    if (status) {
      whereClause.status = status;
    }

    console.log('Fetching borrow history for user:', user_id, 'Filter:', whereClause);

    const { count, rows } = await BorrowedBook.findAndCountAll({
      where: whereClause,
      include: [{
        model: Book,
        as: 'book',
        include: [{
          model: Category,
          as: 'category'
        }]
      }],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']]
    });

    console.log('Found borrow records:', count);

    // Calculate current fine for active borrows
    const borrowsWithFines = rows.map(borrow => {
      const borrowObj = borrow.toJSON();
      if (borrow.status !== 'returned') {
        const overdueInfo = getOverdueInfo(borrow.due_date, borrow.return_date, borrow.issue_date);
        borrowObj.currentFine = overdueInfo.fine;
        borrowObj.isOverdue = overdueInfo.isOverdue;
        borrowObj.daysOverdue = overdueInfo.daysOverdue;
      }
      return borrowObj;
    });

    res.json({
      success: true,
      data: {
        borrows: borrowsWithFines,
        pagination: {
          total: count,
          page: parseInt(page),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit)
        }
      }
    });
  } catch (error) {    console.error('Error in getBorrowHistory:', error);    next(error);
  }
};

/**
 * Get current borrowed books (active)
 * GET /api/borrow/current
 */
const getCurrentBorrows = async (req, res, next) => {
  try {
    const user_id = req.user.id;
    const { maxAllowedBorrows } = getBorrowPolicy(req.user.role);

    const borrows = await BorrowedBook.findAll({
      where: {
        user_id,
        status: ['issued', 'overdue', 'return_requested']
      },
      include: [{
        model: Book,
        as: 'book',
        include: [{
          model: Category,
          as: 'category'
        }]
      }],
      order: [['due_date', 'ASC']]
    });

    // Calculate current fines and update overdue status
    const borrowsWithFines = await Promise.all(
      borrows.map(async (borrow) => {
        const borrowObj = borrow.toJSON();
        const overdueInfo = getOverdueInfo(borrow.due_date, null, borrow.issue_date);
        
        borrowObj.currentFine = overdueInfo.fine;
        borrowObj.isOverdue = overdueInfo.isOverdue;
        borrowObj.daysOverdue = overdueInfo.daysOverdue;

        // Update status to overdue if needed
        if (overdueInfo.isOverdue && borrow.status !== 'overdue') {
          borrow.status = 'overdue';
          await borrow.save();
          borrowObj.status = 'overdue';
        }

        return borrowObj;
      })
    );

    const totalActiveBorrows = borrowsWithFines.filter(borrow =>
      ['issued', 'overdue', 'return_requested'].includes(borrow.status)
    ).length;

    res.json({
      success: true,
      data: {
        borrows: borrowsWithFines,
        total_active_borrows: totalActiveBorrows,
        max_allowed_borrows: maxAllowedBorrows
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get all issued books (Admin)
 * GET /api/borrow/issued
 */
const getAllIssuedBooks = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status = '' } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {};
    if (status) {
      // Lost cases can become "closed" after fine settlement, so include both.
      if (status === 'lost') {
        whereClause.status = { [Op.in]: ['lost', 'closed'] };
      } else {
        whereClause.status = status;
      }
    } else {
      // Default: show all admin-visible active/lost lifecycle states.
      whereClause.status = { [Op.in]: ['issued', 'overdue', 'return_requested', 'lost', 'closed'] };
    }

    const { count, rows } = await BorrowedBook.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: Book,
          as: 'book',
          include: [{
            model: Category,
            as: 'category'
          }]
        },
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email', 'department']
        }
      ],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['due_date', 'ASC']]
    });

    // Calculate current fines
    const borrowsWithFines = rows.map(borrow => {
      const borrowObj = borrow.toJSON();
      if (borrow.status !== 'returned') {
        const overdueInfo = getOverdueInfo(borrow.due_date, null, borrow.issue_date);
        borrowObj.currentFine = overdueInfo.fine;
        borrowObj.isOverdue = overdueInfo.isOverdue;
        borrowObj.daysOverdue = overdueInfo.daysOverdue;
      }
      return borrowObj;
    });

    res.json({
      success: true,
      data: {
        borrows: borrowsWithFines,
        pagination: {
          total: count,
          page: parseInt(page),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Approve return request (Admin)
 * POST /api/admin/borrow/:id/approve-return
 */
const approveReturn = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { id } = req.params;
    const { condition, damage_amount, damage_note } = req.body;

    // Validate condition
    if (!['good', 'damaged', 'lost'].includes(condition)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Invalid condition. Must be: good, damaged, or lost'
      });
    }

    // Find borrow record
    const borrowRecord = await BorrowedBook.findByPk(id, {
      include: [{
        model: Book,
        as: 'book'
      }],
      transaction
    });

    if (!borrowRecord) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found'
      });
    }

    // Validate status
    if (!['return_requested', 'overdue', 'issued'].includes(borrowRecord.status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot approve return for status: ${borrowRecord.status}`
      });
    }

    const today = new Date();
    let finesCreated = [];

    // CASE C - LOST
    if (condition === 'lost') {
      borrowRecord.status = 'lost';
      borrowRecord.return_date = today;
      await borrowRecord.save({ transaction });

      // Create lost book fine
      const lostAmount = damage_amount || 500; // Default lost book fine
      const lostFine = await FinePayment.create({
        user_id: borrowRecord.user_id,
        borrow_id: borrowRecord.id,
        amount: lostAmount,
        fine_reason: 'lost_book',
        payment_status: 'pending',
        notes: damage_note || 'Book reported as lost by admin'
      }, { transaction });
      
      finesCreated.push({ type: 'lost_book', amount: lostAmount });

      // DO NOT increase available copies for lost books
      await transaction.commit();

      return res.json({
        success: true,
        message: 'Book marked as lost. Fine has been recorded.',
        data: {
          borrowRecord,
          finesCreated
        }
      });
    }

    // CASE A & B - GOOD or DAMAGED
    // Check for overdue and create overdue fine if needed
    const fine = calculateFine(borrowRecord.due_date, today, borrowRecord.issue_date);

    if (fine > 0) {
      // Check if overdue fine already exists
      const existingFine = await FinePayment.findOne({
        where: {
          borrow_id: borrowRecord.id,
          fine_reason: 'overdue'
        },
        transaction
      });

      if (!existingFine) {
        await FinePayment.create({
          user_id: borrowRecord.user_id,
          borrow_id: borrowRecord.id,
          amount: fine,
          fine_reason: 'overdue',
          payment_status: 'pending'
        }, { transaction });

        finesCreated.push({ type: 'overdue', amount: fine });
      }
    }

    // CASE B - DAMAGED
    if (condition === 'damaged') {
      if (!damage_amount || damage_amount <= 0) {
        await transaction.rollback();
        return res.status(400).json({
          success: false,
          message: 'Damage amount is required for damaged books'
        });
      }

      // Create damage fine
      await FinePayment.create({
        user_id: borrowRecord.user_id,
        borrow_id: borrowRecord.id,
        amount: damage_amount,
        fine_reason: 'damaged_book',
        payment_status: 'pending',
        notes: damage_note || 'Book returned with damage'
      }, { transaction });
      
      finesCreated.push({ type: 'damaged_book', amount: damage_amount });
    }

    // Update borrow record
    borrowRecord.return_date = today;
    borrowRecord.status = 'returned';
    await borrowRecord.save({ transaction });

    // Increase book available copies
    const book = await Book.findByPk(borrowRecord.book_id, { transaction });
    if (book) {
      book.available_copies += 1;
      await book.save({ transaction });
    }

    await transaction.commit();

    let message = 'Return approved successfully';
    if (finesCreated.length > 0) {
      const fineTypes = finesCreated.map(f => f.type).join(' and ');
      message += `. Fine(s) created: ${fineTypes}`;
    }

    res.json({
      success: true,
      message,
      data: {
        borrowRecord,
        finesCreated
      }
    });
  } catch (error) {
    await transaction.rollback();
    next(error);
  }
};

/**
 * Reject return request (Admin)
 * PUT /api/admin/borrow/:id/reject-return
 */
const rejectReturn = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const borrowRecord = await BorrowedBook.findByPk(id);

    if (!borrowRecord) {
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found'
      });
    }

    if (borrowRecord.status !== 'return_requested') {
      return res.status(400).json({
        success: false,
        message: 'Only return requests can be rejected'
      });
    }

    // Change status back to issued or overdue based on due date
    const today = new Date();
    const dueDate = new Date(borrowRecord.due_date);
    borrowRecord.status = today > dueDate ? 'overdue' : 'issued';
    await borrowRecord.save();

    res.json({
      success: true,
      message: 'Return request rejected',
      data: borrowRecord
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Mark book as lost (Admin)
 * POST /api/admin/borrow/:id/mark-lost
 */
const markAsLost = async (req, res, next) => {
  const transaction = await sequelize.transaction();
  
  try {
    const { id } = req.params;
    const { fine_amount, note } = req.body;

    const borrowRecord = await BorrowedBook.findByPk(id, { transaction });

    if (!borrowRecord) {
      await transaction.rollback();
      return res.status(404).json({
        success: false,
        message: 'Borrow record not found'
      });
    }

    if (!['issued', 'overdue'].includes(borrowRecord.status)) {
      await transaction.rollback();
      return res.status(400).json({
        success: false,
        message: 'Can only mark issued or overdue books as lost'
      });
    }

    // Update status
    borrowRecord.status = 'lost';
    borrowRecord.return_date = new Date();
    await borrowRecord.save({ transaction });

    // Create lost book fine
    const lostAmount = fine_amount || 500;
    await FinePayment.create({
      user_id: borrowRecord.user_id,
      borrow_id: borrowRecord.id,
      amount: lostAmount,
      fine_reason: 'lost_book',
      payment_status: 'pending',
      notes: note || 'Book marked as lost by admin'
    }, { transaction });

    await transaction.commit();

    res.json({
      success: true,
      message: 'Book marked as lost. Fine has been recorded.',
      data: borrowRecord
    });
  } catch (error) {
    await transaction.rollback();
    next(error);
  }
};

module.exports = {
  borrowBook,
  returnBook,
  renewBook,
  getBorrowHistory,
  getCurrentBorrows,
  getAllIssuedBooks,
  approveReturn,
  rejectReturn,
  markAsLost
};
