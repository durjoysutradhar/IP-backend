/**
 * Resource Routes
 * Routes for digital resource management and access
 */

const express = require('express');
const { body, query } = require('express-validator');
const resourceController = require('../controllers/resource.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validation.middleware');

const router = express.Router();

const resourceTypeValidation = body('resource_type')
  .isIn(resourceController.RESOURCE_TYPES)
  .withMessage('Invalid resource type');

const accessTypeValidation = body('access_type')
  .isIn(resourceController.ACCESS_TYPES)
  .withMessage('Invalid access type');

router.get(
  '/public',
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  resourceController.getPublicResources
);

router.get(
  '/',
  authenticate,
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('accessType').optional().isIn(resourceController.ACCESS_TYPES),
    query('resourceType').optional().isIn(resourceController.RESOURCE_TYPES)
  ],
  validate,
  resourceController.getResources
);

router.get('/:id', authenticate, resourceController.getResourceById);

router.post(
  '/:id/track-access',
  authenticate,
  authorize('student', 'teacher', 'admin'),
  resourceController.trackResourceAccess
);

router.post(
  '/',
  authenticate,
  authorize('admin'),
  resourceController.upload.single('file'),
  [
    body('title').trim().notEmpty().withMessage('Resource title is required'),
    body('author_source').trim().notEmpty().withMessage('Author or source is required'),
    resourceTypeValidation,
    accessTypeValidation,
    body('external_link').optional({ checkFalsy: true }).isURL().withMessage('External link must be a valid URL')
  ],
  validate,
  resourceController.createResource
);

router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  resourceController.upload.single('file'),
  [
    body('title').optional().trim().notEmpty(),
    body('author_source').optional().trim().notEmpty(),
    body('resource_type').optional().isIn(resourceController.RESOURCE_TYPES),
    body('access_type').optional().isIn(resourceController.ACCESS_TYPES),
    body('external_link').optional({ nullable: true, checkFalsy: true }).isURL().withMessage('External link must be a valid URL'),
    body('is_active').optional().isBoolean().withMessage('is_active must be true or false')
  ],
  validate,
  resourceController.updateResource
);

router.delete('/:id', authenticate, authorize('admin'), resourceController.deleteResource);

router.get(
  '/teacher/my-materials',
  authenticate,
  authorize('teacher'),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  resourceController.getMyMaterials
);

router.post(
  '/teacher/materials',
  authenticate,
  authorize('teacher'),
  resourceController.upload.single('file'),
  [
    body('title').trim().notEmpty().withMessage('Title is required'),
    body('department_or_course').trim().notEmpty().withMessage('Department or course is required'),
    body('material_type').optional().isString(),
    body('external_link').optional({ checkFalsy: true }).isURL().withMessage('External link must be a valid URL')
  ],
  validate,
  resourceController.createTeacherMaterial
);

router.put(
  '/teacher/materials/:id',
  authenticate,
  authorize('teacher'),
  resourceController.upload.single('file'),
  [
    body('title').optional().trim().notEmpty(),
    body('department_or_course').optional().trim().notEmpty(),
    body('material_type').optional().isString(),
    body('external_link').optional({ nullable: true, checkFalsy: true }).isURL().withMessage('External link must be a valid URL'),
    body('is_active').optional().isBoolean().withMessage('is_active must be true or false')
  ],
  validate,
  resourceController.updateMyMaterial
);

router.delete(
  '/teacher/materials/:id',
  authenticate,
  authorize('teacher'),
  resourceController.deleteMyMaterial
);

module.exports = router;
