/**
 * Notice Controller
 * Handles admin notice management and public notice feed.
 */

const { Op } = require('sequelize');
const { Notice, User } = require('../models');

const toBoolean = (value, fallback = true) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return fallback;
};

/**
 * POST /api/notices
 * Create notice (Admin)
 */
const createNotice = async (req, res, next) => {
  try {
    const { title, content, is_published } = req.body;
    const publishNow = toBoolean(is_published, true);

    const notice = await Notice.create({
      title: title.trim(),
      content: content.trim(),
      is_published: publishNow,
      published_at: publishNow ? new Date() : null,
      created_by: req.user.id
    });

    res.status(201).json({
      success: true,
      message: 'Notice created successfully',
      data: notice
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notices
 * Get all notices (Admin)
 */
const getAdminNotices = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', status = 'all' } = req.query;
    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const whereClause = {};
    if (search.trim()) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search.trim()}%` } },
        { content: { [Op.like]: `%${search.trim()}%` } }
      ];
    }

    if (status === 'published') {
      whereClause.is_published = true;
    } else if (status === 'draft') {
      whereClause.is_published = false;
    }

    const { count, rows } = await Notice.findAndCountAll({
      where: whereClause,
      include: [{
        model: User,
        as: 'publisher',
        attributes: ['id', 'name', 'email']
      }],
      limit: parseInt(limit, 10),
      offset,
      order: [
        ['is_published', 'DESC'],
        ['published_at', 'DESC'],
        ['created_at', 'DESC']
      ]
    });

    res.json({
      success: true,
      data: {
        notices: rows,
        pagination: {
          total: count,
          page: parseInt(page, 10),
          pages: Math.ceil(count / parseInt(limit, 10)),
          limit: parseInt(limit, 10)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/notices/:id
 * Update notice (Admin)
 */
const updateNotice = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { title, content, is_published } = req.body;

    const notice = await Notice.findByPk(id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: 'Notice not found'
      });
    }

    const nextPublished = toBoolean(is_published, notice.is_published);

    notice.title = title.trim();
    notice.content = content.trim();
    notice.is_published = nextPublished;

    // Set publish timestamp when newly published; clear when moved to draft.
    if (nextPublished && !notice.published_at) {
      notice.published_at = new Date();
    } else if (!nextPublished) {
      notice.published_at = null;
    }

    await notice.save();

    res.json({
      success: true,
      message: 'Notice updated successfully',
      data: notice
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/notices/:id
 * Delete notice (Admin)
 */
const deleteNotice = async (req, res, next) => {
  try {
    const { id } = req.params;

    const notice = await Notice.findByPk(id);
    if (!notice) {
      return res.status(404).json({
        success: false,
        message: 'Notice not found'
      });
    }

    await notice.destroy();

    res.json({
      success: true,
      message: 'Notice deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notices/public
 * Get published notices for landing page (Public)
 */
const getPublicNotices = async (req, res, next) => {
  try {
    const { limit = 8 } = req.query;

    const notices = await Notice.findAll({
      where: { is_published: true },
      attributes: ['id', 'title', 'content', 'published_at', 'created_at'],
      limit: Math.min(parseInt(limit, 10) || 8, 20),
      order: [
        ['published_at', 'DESC'],
        ['created_at', 'DESC']
      ]
    });

    res.json({
      success: true,
      data: notices
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createNotice,
  getAdminNotices,
  updateNotice,
  deleteNotice,
  getPublicNotices
};
