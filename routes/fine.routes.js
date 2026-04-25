/**
 * Fine Routes
 * All endpoints for fine management
 */

const express = require('express');
const router = express.Router();
const { 
  getMyFines, 
  payFine, 
  recordFine, 
  getOverdueForBorrow,
  getFineStats,
  getAllFines,
  cancelFine,
  reportLost,
  getMyBorrows,
  approveFine,
  rejectFine
} = require('../controllers/fine.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

// All routes require authentication
router.use(authenticate);

// Student & Admin routes
router.get('/my-fines', getMyFines);
router.get('/my-borrows', getMyBorrows);
router.post('/:id/pay', payFine);
router.post('/report-lost/:borrowId', reportLost);
router.get('/overdue/:borrowId', getOverdueForBorrow);

// Admin only routes
router.post('/', authorize('admin'), recordFine);
router.get('/stats', authorize('admin'), getFineStats);
router.get('/admin/all', authorize('admin'), getAllFines);
router.put('/:id/cancel', authorize('admin'), cancelFine);
router.put('/:id/approve', authorize('admin'), approveFine);
router.put('/:id/reject', authorize('admin'), rejectFine);

module.exports = router;
