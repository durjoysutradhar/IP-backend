/**
 * Report Routes
 * Routes for generating admin analytics (Admin)
 */

const express = require('express');
const router = express.Router();
const { query } = require('express-validator');
const adminReportsController = require('../controllers/adminReports.controller');
const reportController = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

/**
 * @route   GET /api/reports/overview
 * @desc    Get overview KPI metrics
 * @access  Private (Admin)
 */
router.get('/overview', authenticate, authorize('admin'), adminReportsController.getOverview);

/**
 * @route   GET /api/reports/departments
 * @desc    Department-wise analytics
 * @access  Private (Admin)
 */
router.get('/departments', authenticate, authorize('admin'), adminReportsController.getDepartmentAnalytics);

/**
 * @route   GET /api/reports/fine-trend
 * @desc    Monthly fine collection trend
 * @access  Private (Admin)
 */
router.get(
  '/fine-trend',
  authenticate,
  authorize('admin'),
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601()
  ],
  validate,
  adminReportsController.getFineTrend
);

/**
 * @route   GET /api/reports/borrow-trend
 * @desc    Monthly borrow trend
 * @access  Private (Admin)
 */
router.get(
  '/borrow-trend',
  authenticate,
  authorize('admin'),
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601()
  ],
  validate,
  adminReportsController.getBorrowTrend
);

/**
 * @route   GET /api/reports/top-borrowed
 * @desc    Top 5 most borrowed books
 * @access  Private (Admin)
 */
router.get('/top-borrowed', authenticate, authorize('admin'), adminReportsController.getTopBorrowedBooks);

/**
 * @route   GET /api/reports/resource-insights
 * @desc    Resource analytics for admin reports
 * @access  Private (Admin)
 */
router.get('/resource-insights', authenticate, authorize('admin'), adminReportsController.getResourceInsights);

/**
 * @route   GET /api/reports/overdue
 * @desc    Overdue detailed report
 * @access  Private (Admin)
 */
router.get('/overdue', authenticate, authorize('admin'), adminReportsController.getOverdueDetails);

/**
 * @route   GET /api/reports/export/overdue
 * @desc    Export overdue report as CSV
 * @access  Private (Admin)
 */
router.get('/export/overdue', authenticate, authorize('admin'), adminReportsController.exportOverdueCsv);

/**
 * @route   GET /api/reports/export/fines
 * @desc    Export fine report as CSV
 * @access  Private (Admin)
 */
router.get(
  '/export/fines',
  authenticate,
  authorize('admin'),
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601()
  ],
  validate,
  adminReportsController.exportFineReportCsv
);

/**
 * @route   GET /api/reports/statistics
 * @desc    General library statistics
 * @access  Private (Admin)
 */
router.get('/statistics', authenticate, authorize('admin'), reportController.getGeneralStatistics);

/**
 * @route   GET /api/reports/overdue-statistics
 * @desc    Overdue statistics
 * @access  Private (Admin)
 */
router.get('/overdue-statistics', authenticate, authorize('admin'), reportController.getOverdueStatistics);

/**
 * @route   GET /api/reports/most-borrowed-books
 * @desc    Most borrowed books
 * @access  Private (Admin)
 */
router.get('/most-borrowed-books', authenticate, authorize('admin'), reportController.getMostBorrowedBooks);

/**
 * @route   GET /api/reports/most-active-students
 * @desc    Most active students
 * @access  Private (Admin)
 */
router.get('/most-active-students', authenticate, authorize('admin'), reportController.getMostActiveStudents);

/**
 * @route   GET /api/reports/borrowing-trends
 * @desc    Borrowing trends (last 6 months)
 * @access  Private (Admin)
 */
router.get('/borrowing-trends', authenticate, authorize('admin'), reportController.getBorrowingTrends);

module.exports = router;
