/**
 * Borrow Routes
 * Routes for borrowing, returning, and renewing books
 */

const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const borrowController = require('../controllers/borrow.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

/**
 * @route   POST /api/borrow
 * @desc    Borrow a book
 * @access  Private (Student/Teacher)
 */
router.post(
  '/',
  authenticate,
  authorize('student', 'teacher'),
  [
    body('book_id').isInt().withMessage('Valid book ID is required')
  ],
  validate,
  borrowController.borrowBook
);

/**
 * @route   GET /api/borrow/current
 * @desc    Get current borrowed books
 * @access  Private (Student/Teacher)
 */
router.get(
  '/current',
  authenticate,
  authorize('student', 'teacher'),
  borrowController.getCurrentBorrows
);

/**
 * @route   GET /api/borrow/history
 * @desc    Get user's borrowing history
 * @access  Private (Student/Teacher)
 */
router.get(
  '/history',
  authenticate,
  authorize('student', 'teacher'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  borrowController.getBorrowHistory
);

/**
 * @route   GET /api/borrow/issued
 * @desc    Get all issued books (Admin)
 * @access  Private (Admin)
 */
router.get(
  '/issued',
  authenticate,
  authorize('admin'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  borrowController.getAllIssuedBooks
);

/**
 * @route   PUT /api/borrow/:id/return
 * @desc    Return a borrowed book
 * @access  Private (Student/Teacher)
 */
router.put(
  '/:id/return',
  authenticate,
  authorize('student', 'teacher'),
  borrowController.returnBook
);

/**
 * @route   PUT /api/borrow/:id/renew
 * @desc    Renew a borrowed book
 * @access  Private (Student/Teacher)
 */
router.put(
  '/:id/renew',
  authenticate,
  authorize('student', 'teacher'),
  borrowController.renewBook
);

/**
 * @route   POST /api/admin/borrow/:id/approve-return
 * @desc    Approve return request (Admin)
 * @access  Private (Admin)
 */
router.post(
  '/admin/:id/approve-return',
  authenticate,
  authorize('admin'),
  [
    body('condition').isIn(['good', 'damaged', 'lost']).withMessage('Invalid condition'),
    body('damage_amount').optional().isFloat({ min: 0 }),
    body('damage_note').optional().trim()
  ],
  validate,
  borrowController.approveReturn
);

/**
 * @route   PUT /api/admin/borrow/:id/reject-return
 * @desc    Reject return request (Admin)
 * @access  Private (Admin)
 */
router.put(
  '/admin/:id/reject-return',
  authenticate,
  authorize('admin'),
  borrowController.rejectReturn
);

/**
 * @route   POST /api/admin/borrow/:id/mark-lost
 * @desc    Mark book as lost (Admin)
 * @access  Private (Admin)
 */
router.post(
  '/admin/:id/mark-lost',
  authenticate,
  authorize('admin'),
  [
    body('fine_amount').optional().isFloat({ min: 0 }),
    body('note').optional().trim()
  ],
  validate,
  borrowController.markAsLost
);

module.exports = router;
