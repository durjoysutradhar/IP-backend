/**
 * User Controller
 * Handles user management (Admin operations)
 */

const { User, BorrowedBook, Book, FinePayment, Category } = require('../models');
const { Op } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Get all users with pagination
 * GET /api/users
 */
const getAllUsers = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = '',
      role = ''
    } = req.query;

    const offset = (page - 1) * limit;

    // Build where clause
    const whereClause = {};
    if (search) {
      whereClause[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { department: { [Op.like]: `%${search}%` } }
      ];
    }
    if (role) {
      whereClause.role = role;
    }

    const { count, rows } = await User.findAndCountAll({
      where: whereClause,
      attributes: { exclude: ['password'] },
      limit: parseInt(limit),
      offset: parseInt(offset),
      order: [['created_at', 'DESC']]
    });

    res.json({
      success: true,
      data: {
        users: rows,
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
 * Get user by ID
 * GET /api/users/:id
 */
const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const user = await User.findByPk(id, {
      attributes: { exclude: ['password'] },
      include: [{
        model: BorrowedBook,
        as: 'borrowedBooks',
        include: [{
          model: Book,
          as: 'book'
        }],
        order: [['created_at', 'DESC']],
        limit: 10
      }]
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Delete user (Admin only)
 * DELETE /api/users/:id
 */
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Prevent deleting yourself
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your own account'
      });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check for active borrows
    const activeBorrows = await BorrowedBook.count({
      where: {
        user_id: id,
        status: ['issued', 'overdue', 'return_requested']
      }
    });

    if (activeBorrows > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete user with active borrows'
      });
    }

    await user.destroy();

    res.json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update user role (Admin only)
 * PUT /api/users/:id/role
 */
const updateUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['admin', 'student'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role'
      });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    user.role = role;
    await user.save();

    res.json({
      success: true,
      message: 'User role updated successfully',
      data: user.toAuthJSON()
    });
  } catch (error) {
    next(error);
  }
};
/**
 * Get comprehensive user activity (Admin only)
 * GET /api/users/:id/activity
 */
const getUserActivity = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get user details
    const user = await User.findByPk(id, {
      attributes: { exclude: ['password'] }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Get all borrows (current and historical)
    const allBorrows = await BorrowedBook.findAll({
      where: { user_id: id },
      include: [
        {
          model: Book,
          as: 'book',
          attributes: ['id', 'title', 'author', 'isbn'],
          include: [
            {
              model: Category,
              as: 'category',
              attributes: ['id', 'name']
            }
          ]
        }
      ],
      order: [['created_at', 'DESC']]
    });

    // Get active borrows
    const activeBorrows = allBorrows.filter(b =>
      ['issued', 'overdue', 'return_requested'].includes(b.status)
    );

    // Get all fines
    const allFines = await FinePayment.findAll({
      where: { user_id: id },
      include: [
        {
          model: BorrowedBook,
          as: 'borrowedBook',
          attributes: ['id', 'issue_date', 'due_date', 'return_date', 'status'],
          include: [
            {
              model: Book,
              as: 'book',
              attributes: ['id', 'title', 'author']
            }
          ]
        }
      ],
      order: [['created_at', 'DESC']]
    });

    // Calculate statistics
    const totalBorrows = allBorrows.length;
    const activeBorrowsCount = activeBorrows.length;
    const completedBorrows = allBorrows.filter(b => 
      ['returned', 'closed'].includes(b.status)
    ).length;
    
    const onTimeReturns = allBorrows.filter(b => 
      b.status === 'returned' && b.return_date && b.due_date &&
      new Date(b.return_date) <= new Date(b.due_date)
    ).length;
    
    const lateReturns = allBorrows.filter(b => 
      (b.status === 'returned' && b.return_date && b.due_date &&
       new Date(b.return_date) > new Date(b.due_date)) ||
      b.status === 'overdue'
    ).length;
    
    const lostBooks = allBorrows.filter(b => b.status === 'lost').length;

    // Fine statistics
    const totalFines = allFines.reduce((sum, f) => 
      sum + parseFloat(f.amount), 0
    );
    const pendingFines = allFines
      .filter(f => f.payment_status === 'pending')
      .reduce((sum, f) => sum + parseFloat(f.amount), 0);
    const paidFines = allFines
      .filter(f => f.payment_status === 'paid')
      .reduce((sum, f) => sum + parseFloat(f.amount), 0);
    const cancelledFines = allFines
      .filter(f => f.payment_status === 'cancelled')
      .reduce((sum, f) => sum + parseFloat(f.amount), 0);

    // Fine counts by type
    const overdueFineCount = allFines.filter(f => f.fine_reason === 'overdue').length;
    const lostBookFineCount = allFines.filter(f => f.fine_reason === 'lost_book').length;
    const damagedBookFineCount = allFines.filter(f => f.fine_reason === 'damaged_book').length;

    // Most borrowed categories
    const categoryBorrows = {};
    allBorrows.forEach(borrow => {
      const categoryName = borrow.book?.category?.name || 'Unknown';
      categoryBorrows[categoryName] = (categoryBorrows[categoryName] || 0) + 1;
    });
    const mostBorrowedCategories = Object.entries(categoryBorrows)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Recent activity (last 10 borrows)
    const recentActivity = allBorrows.slice(0, 10);

    res.json({
      success: true,
      data: {
        user: user,
        statistics: {
          totalBorrows,
          activeBorrowsCount,
          completedBorrows,
          onTimeReturns,
          lateReturns,
          lostBooks,
          onTimePercentage: totalBorrows > 0 
            ? ((onTimeReturns / completedBorrows) * 100).toFixed(1) 
            : 0
        },
        fines: {
          total: totalFines.toFixed(2),
          pending: pendingFines.toFixed(2),
          paid: paidFines.toFixed(2),
          cancelled: cancelledFines.toFixed(2),
          counts: {
            overdue: overdueFineCount,
            lostBook: lostBookFineCount,
            damagedBook: damagedBookFineCount
          },
          history: allFines
        },
        borrows: {
          active: activeBorrows,
          history: allBorrows,
          mostBorrowedCategories
        },
        recentActivity
      }
    });
  } catch (error) {
    console.error('Error fetching user activity:', error);
    next(error);
  }
};

/**
 * Get current user profile
 * GET /api/users/profile/me
 */
const getMyProfile = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Update current user profile
 * PUT /api/users/profile/me
 */
const updateMyProfile = async (req, res, next) => {
  try {
    const { name, department, student_id, phone } = req.body;
    const user = await User.findByPk(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Check if student_id is being changed and if it's already taken
    if (student_id && student_id !== user.student_id) {
      const existingUser = await User.findOne({
        where: {
          student_id,
          id: { [Op.ne]: req.user.id }
        }
      });

      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'Student ID already exists'
        });
      }
    }

    // Update fields
    if (name) user.name = name;
    if (department !== undefined) user.department = department;
    if (student_id !== undefined) user.student_id = student_id;
    if (phone !== undefined) user.phone = phone;

    await user.save();

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        student_id: user.student_id,
        phone: user.phone
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  deleteUser,
  updateUserRole,
  getUserActivity,
  getMyProfile,
  updateMyProfile
};
