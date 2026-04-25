/**
 * Note Controller
 * Handles study notes upload, approval, and download
 */

const { Note, Book, User } = require('../models');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const os = require('node:os');

const resolveUploadPath = (configuredPath, fallbackFolder) => {
  if (configuredPath && path.isAbsolute(configuredPath)) {
    return configuredPath;
  }

  return path.join(os.tmpdir(), 'uploads', fallbackFolder);
};

// Configure multer for file upload
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadPath = resolveUploadPath(process.env.UPLOAD_PATH, 'notes');
    try {
      await fs.mkdir(uploadPath, { recursive: true });
      cb(null, uploadPath);
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'note-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['.pdf', '.doc', '.docx'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedTypes.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and DOC files are allowed'));
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 // 5MB default
  }
});

/**
 * POST /api/notes
 * Upload a note/PDF
 */
const uploadNote = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded'
      });
    }

    const { title, book_id } = req.body;
    const user_id = req.user.id;

    // Verify book exists
    const book = await Book.findByPk(book_id);
    if (!book) {
      // Delete uploaded file
      await fs.unlink(req.file.path);
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    // Create note record
    const note = await Note.create({
      book_id,
      user_id,
      title,
      file_url: `/uploads/notes/${req.file.filename}`,
      file_name: req.file.originalname,
      approved: false // Requires admin approval
    });

    const noteWithDetails = await Note.findByPk(note.id, {
      include: [
        {
          model: Book,
          as: 'book',
          attributes: ['id', 'title']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'name']
        }
      ]
    });

    res.status(201).json({
      success: true,
      message: 'Note uploaded successfully. Pending admin approval.',
      data: noteWithDetails
    });
  } catch (error) {
    // Delete uploaded file on error
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (err) {
        console.error('Error deleting file:', err);
      }
    }
    next(error);
  }
};

/**
 * GET /api/notes/book/:bookId
 * Get notes for a book
 */
const getNotesByBook = async (req, res, next) => {
  try {
    const { bookId } = req.params;
    const { approved } = req.query;
    
    const whereClause = { book_id: bookId };
    
    // Students can only see approved notes
    if (req.user.role === 'student') {
      whereClause.approved = true;
    } else if (approved !== undefined) {
      // Admin can filter by approval status
      whereClause.approved = approved === 'true';
    }

    const notes = await Note.findAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'name']
        }
      ],
      order: [['uploaded_at', 'DESC']]
    });

    res.json({
      success: true,
      data: notes
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notes
 * Get all notes (Admin - for moderation)
 */
const getAllNotes = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, approved } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {};
    if (approved !== undefined) {
      whereClause.approved = approved === 'true';
    }

    const { count, rows } = await Note.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: Book,
          as: 'book',
          attributes: ['id', 'title']
        },
        {
          model: User,
          as: 'uploader',
          attributes: ['id', 'name', 'email']
        }
      ],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['uploaded_at', 'DESC']]
    });

    res.json({
      success: true,
      data: {
        notes: rows,
        pagination: {
          total: count,
          page: parseInt(page),
          pages: Math.ceil(count / limit),
          limit: parseInt(limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/notes/:id/approve
 * Approve/reject a note (Admin)
 */
const approveNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { approved } = req.body;

    const note = await Note.findByPk(id);
    if (!note) {
      return res.status(404).json({
        success: false,
        message: 'Note not found'
      });
    }

    note.approved = approved;
    await note.save();

    res.json({
      success: true,
      message: `Note ${approved ? 'approved' : 'rejected'} successfully`,
      data: note
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/notes/:id
 * Delete a note
 */
const deleteNote = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user_id = req.user.id;
    const isAdmin = req.user.role === 'admin';

    const note = await Note.findByPk(id);
    if (!note) {
      return res.status(404).json({
        success: false,
        message: 'Note not found'
      });
    }

    // Only admin or note owner can delete
    if (!isAdmin && note.user_id !== user_id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this note'
      });
    }

    // Delete file from filesystem
    try {
      const filePath = path.join(__dirname, '..', note.file_url);
      await fs.unlink(filePath);
    } catch (error) {
      console.error('Error deleting file:', error);
      // Continue with database deletion even if file deletion fails
    }

    await note.destroy();

    res.json({
      success: true,
      message: 'Note deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/notes/my-notes
 * Get user's uploaded notes
 */
const getMyNotes = async (req, res, next) => {
  try {
    const user_id = req.user.id;

    const notes = await Note.findAll({
      where: { user_id },
      include: [{
        model: Book,
        as: 'book',
        attributes: ['id', 'title']
      }],
      order: [['uploaded_at', 'DESC']]
    });

    res.json({
      success: true,
      data: notes
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  upload,
  uploadNote,
  getNotesByBook,
  getAllNotes,
  getMyNotes,
  approveNote,
  deleteNote
};
