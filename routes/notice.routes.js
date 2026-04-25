/**
 * Notice Routes
 * Admin notice publishing and public notice feed.
 */

const express = require('express');
const { body, query } = require('express-validator');
const noticeController = require('../controllers/notice.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

const router = express.Router();

router.get(
  '/public',
  [query('limit').optional().isInt({ min: 1, max: 20 })],
  validate,
  noticeController.getPublicNotices
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  [
    body('title').trim().notEmpty().withMessage('Notice title is required'),
    body('content').trim().notEmpty().withMessage('Notice content is required'),
    body('is_published').optional().isBoolean().withMessage('is_published must be true or false')
  ],
  validate,
  noticeController.createNotice
);

router.get(
  '/',
  authenticate,
  authorize('admin'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('status').optional().isIn(['all', 'published', 'draft'])
  ],
  validate,
  noticeController.getAdminNotices
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  [
    body('title').trim().notEmpty().withMessage('Notice title is required'),
    body('content').trim().notEmpty().withMessage('Notice content is required'),
    body('is_published').optional().isBoolean().withMessage('is_published must be true or false')
  ],
  validate,
  noticeController.updateNotice
);

router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  noticeController.deleteNotice
);

module.exports = router;
