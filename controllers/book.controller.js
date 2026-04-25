/**
 * Book Controller
 * Handles book CRUD operations and search
 */

const { Book, Category, Note, BorrowedBook, User, sequelize } = require('../models');
const { Op } = require('sequelize');

/**
 * Get all books with pagination and filters
 * GET /api/books
 */
const getAllBooks = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      category = '',
      sortBy = 'created_at',
      order = 'DESC'
    } = req.query;

    const offset = (page - 1) * limit;

    // Build where clause
    const whereClause = {};
    if (search) {
      whereClause[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { author: { [Op.like]: `%${search}%` } },
        { isbn: { [Op.like]: `%${search}%` } }
      ];
    }
    if (category) {
      whereClause.category_id = category;
    }

    const { count, rows } = await Book.findAndCountAll({
      where: whereClause,
      include: [{
        model: Category,
        as: 'category',
        attributes: ['id', 'name']
      }],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [[sortBy, order]],
      distinct: true
    });

    res.json({
      success: true,
      data: {
        books: rows,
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
 * Get book by ID with details
 * GET /api/books/:id
 */
const getBookById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const book = await Book.findByPk(id, {
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        },
        {
          model: Note,
          as: 'notes',
          where: { approved: true },
          required: false,
          include: [{
            model: require('../models').User,
            as: 'uploader',
            attributes: ['id', 'name']
          }]
        }
      ]
    });

    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    res.json({
      success: true,
      data: book
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Create a new book (Admin only)
 * POST /api/books
 */
const createBook = async (req, res, next) => {
  try {
    const {
      title,
      author,
      isbn,
      category_id,
      total_copies,
      description,
      publication_year
    } = req.body;

    // Verify category exists
    const category = await Category.findByPk(category_id);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    const book = await Book.create({
      title,
      author,
      isbn,
      category_id,
      total_copies,
      available_copies: total_copies,
      description,
      publication_year
    });

    const bookWithCategory = await Book.findByPk(book.id, {
      include: [{
        model: Category,
        as: 'category',
        attributes: ['id', 'name']
      }]
    });

    res.status(201).json({
      success: true,
      message: 'Book created successfully',
      data: bookWithCategory
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update book (Admin only)
 * PUT /api/books/:id
 */
const updateBook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      author,
      isbn,
      category_id,
      total_copies,
      description,
      publication_year
    } = req.body;

    const book = await Book.findByPk(id);
    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    // If category_id is being updated, verify it exists
    if (category_id && category_id !== book.category_id) {
      const category = await Category.findByPk(category_id);
      if (!category) {
        return res.status(404).json({
          success: false,
          message: 'Category not found'
        });
      }
    }

    // Update available copies if total copies changed
    if (total_copies && total_copies !== book.total_copies) {
      const difference = total_copies - book.total_copies;
      book.available_copies = Math.max(0, book.available_copies + difference);
    }

    // Update fields
    if (title) book.title = title;
    if (author) book.author = author;
    if (isbn !== undefined) book.isbn = isbn;
    if (category_id) book.category_id = category_id;
    if (total_copies) book.total_copies = total_copies;
    if (description !== undefined) book.description = description;
    if (publication_year) book.publication_year = publication_year;

    await book.save();

    const updatedBook = await Book.findByPk(id, {
      include: [{
        model: Category,
        as: 'category',
        attributes: ['id', 'name']
      }]
    });

    res.json({
      success: true,
      message: 'Book updated successfully',
      data: updatedBook
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete book (Admin only)
 * DELETE /api/books/:id
 */
const deleteBook = async (req, res, next) => {
  try {
    const { id } = req.params;

    const book = await Book.findByPk(id);
    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    // Check if book has active borrows
    const activeBorrows = await BorrowedBook.count({
      where: {
        book_id: id,
        status: ['issued', 'overdue']
      }
    });

    if (activeBorrows > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete book with active borrows'
      });
    }

    await book.destroy();

    res.json({
      success: true,
      message: 'Book deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get recommended books for a user
 * GET /api/books/recommend
 */
const getRecommendedBooks = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit) || 5;

    // Get user's department
    const user = await User.findByPk(userId, {
      attributes: ['id', 'department']
    });

    if (!user || !user.department) {
      return res.json({
        success: true,
        data: []
      });
    }

    // Map full department names to category codes
    const departmentMap = {
      'Computer Science': 'CSE',
      'Computer Science and Engineering': 'CSE',
      'Civil Engineering': 'CE',
      'Electrical and Electronic Engineering': 'EEE',
      'Electrical Engineering': 'EEE',
      'Mechanical Engineering': 'ME',
      'Urban and Regional Planning': 'URP',
      'Materials and Metallurgical Engineering': 'MME',
      'Mechatronics and Systems Engineering': 'MSE',
      'Water Resources Engineering': 'WRE',
      'Architecture': 'ARCHI',
      'Petroleum and Mining Engineering': 'PME'
    };

    // Convert department name to code if needed
    const departmentCode = departmentMap[user.department] || user.department;

    // Find books where category name matches user's department code
    // Sorted by borrow count (most borrowed first)
    const recommendedBooks = await Book.findAll({
      attributes: {
        include: [
          [
            sequelize.literal(`(
              SELECT COUNT(*)
              FROM borrowed_books
              WHERE borrowed_books.book_id = Book.id
            )`),
            'borrow_count'
          ]
        ]
      },
      where: {
        available_copies: { [Op.gt]: 0 }
      },
      include: [{
        model: Category,
        as: 'category',
        attributes: ['id', 'name'],
        where: {
          name: departmentCode
        }
      }],
      order: [[sequelize.literal('borrow_count'), 'DESC']],
      limit: limit
    });

    res.json({
      success: true,
      data: recommendedBooks
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
  getRecommendedBooks
};
