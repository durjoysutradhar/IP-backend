/**
 * Book Routes
 * Routes for book management and search
 */

const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const bookController = require('../controllers/book.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

/**
 * @route   GET /api/books
 * @desc    Get all books with filters and pagination
 * @access  Private
 */
router.get(
  '/',
  authenticate,
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['title', 'author', 'created_at']),
    query('order').optional().isIn(['ASC', 'DESC'])
  ],
  validate,
  bookController.getAllBooks
);

/**
 * @route   GET /api/books/recommend
 * @desc    Get recommended books for current user
 * @access  Private (Student)
 */
router.get(
  '/recommend',
  authenticate,
  authorize('student'),
  bookController.getRecommendedBooks
);

/**
 * @route   GET /api/books/:id
 * @desc    Get book by ID
 * @access  Private
 */
router.get('/:id', authenticate, bookController.getBookById);

/**
 * @route   POST /api/books
 * @desc    Create a new book
 * @access  Private (Admin)
 */
router.post(
  '/',
  authenticate,
  authorize('admin'),
  [
    body('title').trim().notEmpty().withMessage('Book title is required'),
    body('author').trim().notEmpty().withMessage('Author is required'),
    body('category_id').isInt().withMessage('Valid category ID is required'),
    body('total_copies')
      .isInt({ min: 1 })
      .withMessage('Total copies must be at least 1'),
    body('isbn').optional({ checkFalsy: true }).trim(),
    body('description').optional({ checkFalsy: true }).trim(),
    body('publication_year')
      .optional({ checkFalsy: true, nullable: true })
      .isInt({ min: 1000, max: 9999 })
  ],
  validate,
  bookController.createBook
);

/**
 * @route   PUT /api/books/:id
 * @desc    Update book
 * @access  Private (Admin)
 */
router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  [
    body('title').optional().trim().notEmpty(),
    body('author').optional().trim().notEmpty(),
    body('category_id').optional().isInt(),
    body('total_copies').optional().isInt({ min: 0 }),
    body('isbn').optional({ checkFalsy: true }).trim(),
    body('description').optional({ checkFalsy: true }).trim(),
    body('publication_year')
      .optional({ checkFalsy: true, nullable: true })
      .isInt({ min: 1000, max: 9999 })
  ],
  validate,
  bookController.updateBook
);

/**
 * @route   DELETE /api/books/:id
 * @desc    Delete book
 * @access  Private (Admin)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  bookController.deleteBook
);

module.exports = router;
