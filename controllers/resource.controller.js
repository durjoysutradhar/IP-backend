/**
 * Resource Controller
 * Handles digital resources CRUD and discovery
 */

const fs = require('fs').promises;
const path = require('path');
const multer = require('multer');
const { Op } = require('sequelize');
const { Resource, User } = require('../models');
const os = require('node:os');

const resolveUploadPath = (configuredPath, fallbackFolder) => {
  if (configuredPath && path.isAbsolute(configuredPath)) {
    return configuredPath;
  }

  return path.join(os.tmpdir(), 'uploads', fallbackFolder);
};

const RESOURCE_TYPES = [
  'research_paper',
  'ebook',
  'journal',
  'thesis',
  'lecture_notes',
  'faculty_publication'
];

const ACCESS_TYPES = ['open_access', 'subscribed', 'university_repository'];
const TEACHER_MATERIAL_TYPES = [
  'lecture_notes',
  'course_slides',
  'lab_manual',
  'research_paper',
  'study_guide',
  'reading_material'
];

const removeStoredResourceFile = async (fileUrl) => {
  if (!fileUrl) return;

  const fileName = path.basename(fileUrl);
  const filePath = path.join(resolveUploadPath(process.env.RESOURCE_UPLOAD_PATH, 'resources'), fileName);
  try {
    await fs.unlink(filePath);
  } catch (unlinkError) {
    console.error('Error deleting resource file:', unlinkError.message);
  }
};

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadPath = resolveUploadPath(process.env.RESOURCE_UPLOAD_PATH, 'resources');
    try {
      await fs.mkdir(uploadPath, { recursive: true });
      cb(null, uploadPath);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'resource-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xlsx', '.xls'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, DOC, PPT, and XLS files are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_RESOURCE_FILE_SIZE, 10) || 20 * 1024 * 1024
  }
});

const getListWhereClause = (query, isAdmin) => {
  const whereClause = {};
  const { search, accessType, resourceType, department, materialType } = query;

  if (search) {
    whereClause[Op.or] = [
      { title: { [Op.like]: `%${search}%` } },
      { author_source: { [Op.like]: `%${search}%` } },
      { description: { [Op.like]: `%${search}%` } }
    ];
  }

  if (accessType && ACCESS_TYPES.includes(accessType)) {
    whereClause.access_type = accessType;
  }

  if (resourceType && RESOURCE_TYPES.includes(resourceType)) {
    whereClause.resource_type = resourceType;
  }

  if (department) {
    whereClause.department = { [Op.like]: `%${department}%` };
  }

  if (materialType) {
    whereClause.material_type = materialType;
  }

  if (!isAdmin) {
    whereClause.is_active = true;
  }

  return whereClause;
};

const getPublicResources = async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 12 } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {
      access_type: 'open_access',
      is_active: true
    };

    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { author_source: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } }
      ];
    }

    const { count, rows } = await Resource.findAndCountAll({
      where: whereClause,
      attributes: { exclude: ['created_by'] },
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10),
      order: [['created_at', 'DESC']]
    });

    res.json({
      success: true,
      data: {
        resources: rows,
        pagination: {
          total: count,
          page: parseInt(page, 10),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit, 10)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

const getResources = async (req, res, next) => {
  try {
    const { page = 1, limit = 12 } = req.query;
    const offset = (page - 1) * limit;
    const isAdmin = req.user.role === 'admin';
    const whereClause = getListWhereClause(req.query, isAdmin);

    const { count, rows } = await Resource.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ],
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10),
      order: [['created_at', 'DESC']]
    });

    res.json({
      success: true,
      data: {
        resources: rows,
        pagination: {
          total: count,
          page: parseInt(page, 10),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit, 10)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

const getResourceById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'admin';

    const resource = await Resource.findByPk(id, {
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    if (!resource || (!isAdmin && !resource.is_active)) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found'
      });
    }

    res.json({
      success: true,
      data: resource
    });
  } catch (error) {
    next(error);
  }
};

const createResource = async (req, res, next) => {
  try {
    const {
      title,
      author_source,
      resource_type,
      access_type,
      department,
      description,
      material_type,
      external_link
    } = req.body;

    if (!req.file && !external_link) {
      return res.status(400).json({
        success: false,
        message: 'Either file upload or external link is required'
      });
    }

    const resource = await Resource.create({
      title,
      author_source,
      resource_type,
      access_type,
      department: department || null,
      material_type: material_type || null,
      description: description || null,
      external_link: external_link || null,
      file_url: req.file ? `/uploads/resources/${req.file.filename}` : null,
      file_name: req.file ? req.file.originalname : null,
      created_by: req.user.id,
      is_active: true,
      access_count: 0
    });

    const createdResource = await Resource.findByPk(resource.id, {
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Resource created successfully',
      data: createdResource
    });
  } catch (error) {
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error deleting uploaded resource file:', unlinkError.message);
      }
    }
    next(error);
  }
};

const updateResource = async (req, res, next) => {
  try {
    const { id } = req.params;
    const resource = await Resource.findByPk(id);

    if (!resource) {
      if (req.file) {
        await fs.unlink(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: 'Resource not found'
      });
    }

    const {
      title,
      author_source,
      resource_type,
      access_type,
      department,
      material_type,
      description,
      external_link,
      is_active
    } = req.body;

    const nextExternalLink = external_link !== undefined ? external_link || null : resource.external_link;
    const nextFileUrl = req.file ? `/uploads/resources/${req.file.filename}` : resource.file_url;
    const nextFileName = req.file ? req.file.originalname : resource.file_name;

    if (!nextExternalLink && !nextFileUrl) {
      if (req.file) {
        await fs.unlink(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Either file upload or external link is required'
      });
    }

    if (req.file && resource.file_url) {
      await removeStoredResourceFile(resource.file_url);
    }

    resource.title = title !== undefined ? title : resource.title;
    resource.author_source = author_source !== undefined ? author_source : resource.author_source;
    resource.resource_type = resource_type !== undefined ? resource_type : resource.resource_type;
    resource.access_type = access_type !== undefined ? access_type : resource.access_type;
    resource.department = department !== undefined ? department || null : resource.department;
    resource.material_type = material_type !== undefined ? material_type || null : resource.material_type;
    resource.description = description !== undefined ? description || null : resource.description;
    resource.external_link = nextExternalLink;
    resource.file_url = nextFileUrl;
    resource.file_name = nextFileName;
    if (is_active !== undefined) {
      resource.is_active = is_active === true || is_active === 'true';
    }

    await resource.save();

    const updatedResource = await Resource.findByPk(resource.id, {
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    res.json({
      success: true,
      message: 'Resource updated successfully',
      data: updatedResource
    });
  } catch (error) {
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error deleting uploaded resource file:', unlinkError.message);
      }
    }
    next(error);
  }
};

const deleteResource = async (req, res, next) => {
  try {
    const { id } = req.params;
    const resource = await Resource.findByPk(id);

    if (!resource) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found'
      });
    }

    await removeStoredResourceFile(resource.file_url);

    await resource.destroy();

    res.json({
      success: true,
      message: 'Resource deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

const createTeacherMaterial = async (req, res, next) => {
  try {
    const {
      title,
      department_or_course,
      material_type,
      description,
      external_link,
      author_source
    } = req.body;

    if (!req.file && !external_link) {
      return res.status(400).json({
        success: false,
        message: 'Either file upload or external link is required'
      });
    }

    const teacherMaterialType = TEACHER_MATERIAL_TYPES.includes(material_type)
      ? material_type
      : 'lecture_notes';

    const resource = await Resource.create({
      title,
      author_source: author_source || req.user.name || 'Teacher Material',
      resource_type: 'lecture_notes',
      access_type: 'university_repository',
      department: department_or_course || null,
      material_type: teacherMaterialType,
      description: description || null,
      external_link: external_link || null,
      file_url: req.file ? `/uploads/resources/${req.file.filename}` : null,
      file_name: req.file ? req.file.originalname : null,
      created_by: req.user.id,
      is_active: true,
      access_count: 0
    });

    const createdMaterial = await Resource.findByPk(resource.id, {
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Material uploaded successfully',
      data: createdMaterial
    });
  } catch (error) {
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error deleting uploaded teacher material file:', unlinkError.message);
      }
    }
    next(error);
  }
};

const getMyMaterials = async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;

    const { count, rows } = await Resource.findAndCountAll({
      where: {
        created_by: req.user.id,
        access_type: 'university_repository',
        resource_type: 'lecture_notes'
      },
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ],
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10),
      order: [['created_at', 'DESC']]
    });

    res.json({
      success: true,
      data: {
        materials: rows,
        pagination: {
          total: count,
          page: parseInt(page, 10),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit, 10)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

const updateMyMaterial = async (req, res, next) => {
  try {
    const { id } = req.params;
    const material = await Resource.findOne({
      where: {
        id,
        created_by: req.user.id,
        access_type: 'university_repository',
        resource_type: 'lecture_notes'
      }
    });

    if (!material) {
      if (req.file) {
        await fs.unlink(req.file.path);
      }
      return res.status(404).json({
        success: false,
        message: 'Material not found'
      });
    }

    const {
      title,
      department_or_course,
      material_type,
      description,
      external_link,
      author_source,
      is_active
    } = req.body;

    const nextExternalLink = external_link !== undefined ? external_link || null : material.external_link;
    const nextFileUrl = req.file ? `/uploads/resources/${req.file.filename}` : material.file_url;
    const nextFileName = req.file ? req.file.originalname : material.file_name;

    if (!nextExternalLink && !nextFileUrl) {
      if (req.file) {
        await fs.unlink(req.file.path);
      }
      return res.status(400).json({
        success: false,
        message: 'Either file upload or external link is required'
      });
    }

    if (req.file && material.file_url) {
      await removeStoredResourceFile(material.file_url);
    }

    material.title = title !== undefined ? title : material.title;
    material.author_source = author_source !== undefined ? author_source : material.author_source;
    material.department =
      department_or_course !== undefined ? department_or_course || null : material.department;
    material.material_type = material_type !== undefined ? material_type || null : material.material_type;
    material.description = description !== undefined ? description || null : material.description;
    material.external_link = nextExternalLink;
    material.file_url = nextFileUrl;
    material.file_name = nextFileName;
    if (is_active !== undefined) {
      material.is_active = is_active === true || is_active === 'true';
    }

    await material.save();

    const updatedMaterial = await Resource.findByPk(material.id, {
      include: [
        {
          model: User,
          as: 'creator',
          attributes: ['id', 'name', 'email']
        }
      ]
    });

    res.json({
      success: true,
      message: 'Material updated successfully',
      data: updatedMaterial
    });
  } catch (error) {
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkError) {
        console.error('Error deleting uploaded teacher material file:', unlinkError.message);
      }
    }
    next(error);
  }
};

const deleteMyMaterial = async (req, res, next) => {
  try {
    const { id } = req.params;
    const material = await Resource.findOne({
      where: {
        id,
        created_by: req.user.id,
        access_type: 'university_repository',
        resource_type: 'lecture_notes'
      }
    });

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found'
      });
    }

    await removeStoredResourceFile(material.file_url);
    await material.destroy();

    res.json({
      success: true,
      message: 'Material deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

const trackResourceAccess = async (req, res, next) => {
  try {
    const { id } = req.params;
    const resource = await Resource.findByPk(id);

    if (!resource || !resource.is_active) {
      return res.status(404).json({
        success: false,
        message: 'Resource not found'
      });
    }

    resource.access_count = (resource.access_count || 0) + 1;
    await resource.save();

    res.json({
      success: true,
      data: {
        id: resource.id,
        access_count: resource.access_count
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  RESOURCE_TYPES,
  ACCESS_TYPES,
  TEACHER_MATERIAL_TYPES,
  upload,
  getPublicResources,
  getResources,
  getResourceById,
  createResource,
  updateResource,
  deleteResource,
  createTeacherMaterial,
  getMyMaterials,
  updateMyMaterial,
  deleteMyMaterial,
  trackResourceAccess
};
