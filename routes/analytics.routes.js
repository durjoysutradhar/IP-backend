/**
 * Analytics Routes
 * Routes for student behavioral analytics
 */

const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analytics.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

/**
 * @route   GET /api/analytics/student
 * @desc    Get student analytics (behavioral statistics)
 * @access  Private (Student only)
 */
router.get(
  '/student',
  authenticate,
  authorize('student'),
  analyticsController.getStudentAnalytics
);

module.exports = router;
