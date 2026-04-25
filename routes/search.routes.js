/**
 * Search Routes
 * Public search routes used by the landing page.
 */

const express = require('express');
const { query } = require('express-validator');
const searchController = require('../controllers/search.controller');
const validate = require('../middleware/validation.middleware');

const router = express.Router();

router.get(
  '/public',
  [
    query('q')
      .trim()
      .isLength({ min: 2, max: 120 })
      .withMessage('Search keyword must be between 2 and 120 characters')
  ],
  validate,
  searchController.searchPublicCatalogue
);

router.get('/stats', searchController.getPublicStatistics);

module.exports = router;
