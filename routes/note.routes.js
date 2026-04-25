/**
 * Note Routes
 * Routes for uploading and managing study notes
 */

const express = require('express');
const router = express.Router();
const { body, query } = require('express-validator');
const noteController = require('../controllers/note.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

/**
 * @route   POST /api/notes
 * @desc    Upload a note/PDF
 * @access  Private (Student/Teacher)
 */
router.post(
  '/',
  authenticate,
  authorize('student', 'teacher'),
  noteController.upload.single('file'),
  [
    body('title').trim().notEmpty().withMessage('Note title is required'),
    body('book_id').isInt().withMessage('Valid book ID is required')
  ],
  validate,
  noteController.uploadNote
);

/**
 * @route   GET /api/notes
 * @desc    Get all notes (Admin - for moderation)
 * @access  Private (Admin)
 */
router.get(
  '/',
  authenticate,
  authorize('admin'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  noteController.getAllNotes
);

/**
 * @route   GET /api/notes/book/:bookId
 * @desc    Get notes for a specific book
 * @access  Private
 */
router.get(
  '/book/:bookId',
  authenticate,
  noteController.getNotesByBook
);

/**
 * @route   GET /api/notes/my-notes
 * @desc    Get user's uploaded notes
 * @access  Private (Student/Teacher)
 */
router.get(
  '/my-notes',
  authenticate,
  authorize('student', 'teacher'),
  noteController.getMyNotes
);

/**
 * @route   PUT /api/notes/:id/approve
 * @desc    Approve/reject a note
 * @access  Private (Admin)
 */
router.put(
  '/:id/approve',
  authenticate,
  authorize('admin'),
  [
    body('approved').isBoolean().withMessage('Approved must be true or false')
  ],
  validate,
  noteController.approveNote
);

/**
 * @route   DELETE /api/notes/:id
 * @desc    Delete a note
 * @access  Private (Admin or Owner)
 */
router.delete(
  '/:id',
  authenticate,
  noteController.deleteNote
);

module.exports = router;
