/**
 * User Routes
 * Routes for user management (Admin)
 */

const express = require('express');
const router = express.Router();
const { query, body } = require('express-validator');
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

/**
 * @route   GET /api/users
 * @desc    Get all users with pagination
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
  userController.getAllUsers
);

/**
 * @route   GET /api/users/:id/activity
 * @desc    Get comprehensive user activity
 * @access  Private (Admin)
 */
router.get(
  '/:id/activity',
  authenticate,
  authorize('admin'),
  userController.getUserActivity
);

/**
 * @route   GET /api/users/:id
 * @desc    Get user by ID
 * @access  Private (Admin)
 */
router.get(
  '/:id',
  authenticate,
  authorize('admin'),
  userController.getUserById
);

/**
 * @route   PUT /api/users/:id/role
 * @desc    Update user role
 * @access  Private (Admin)
 */
router.put(
  '/:id/role',
  authenticate,
  authorize('admin'),
  [
    body('role').isIn(['admin', 'student', 'teacher']).withMessage('Invalid role')
  ],
  validate,
  userController.updateUserRole
);

/**
 * @route   DELETE /api/users/:id
 * @desc    Delete user
 * @access  Private (Admin)
 */
router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  userController.deleteUser
);

/**
 * @route   GET /api/users/profile/me
 * @desc    Get current user profile
 * @access  Private (Student/Admin)
 */
router.get(
  '/profile/me',
  authenticate,
  userController.getMyProfile
);

/**
 * @route   PUT /api/users/profile/me
 * @desc    Update current user profile
 * @access  Private (Student/Admin)
 */
router.put(
  '/profile/me',
  authenticate,
  [
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'),
    body('department').optional().trim(),
    body('student_id').optional().trim(),
    body('phone').optional().trim()
  ],
  validate,
  userController.updateMyProfile
);

module.exports = router;
