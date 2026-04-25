/**
 * Admin Reports Controller
 * Analytics endpoints for admin dashboard
 */

const { Book, BorrowedBook, User, Category, FinePayment, Resource, sequelize } = require('../models');

const safeNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const buildCsv = (headers, rows) => {
  const escapeValue = (value) => {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeValue).join(',')];
  rows.forEach((row) => {
    lines.push(row.map(escapeValue).join(','));
  });

  return lines.join('\n');
};

const getOverview = async (req, res, next) => {
  try {
    const [totalBooks, totalStudents, activeBorrows, overdueBooks] = await Promise.all([
      Book.count(),
      User.count({ where: { role: 'student' } }),
      BorrowedBook.count({
        where: {
          status: ['issued', 'overdue', 'return_requested']
        }
      }),
      BorrowedBook.count({
        where: {
          status: 'overdue',
          return_date: null
        }
      })
    ]);

    const pendingFines = await FinePayment.sum('amount', {
      where: { payment_status: 'pending' }
    });

    const totalFineCollected = await FinePayment.sum('amount', {
      where: { payment_status: 'paid' }
    });

    res.json({
      success: true,
      data: {
        total_books: totalBooks,
        total_students: totalStudents,
        active_borrows: activeBorrows,
        overdue_books: overdueBooks,
        pending_fines: safeNumber(pendingFines),
        total_fine_collected: safeNumber(totalFineCollected)
      }
    });
  } catch (error) {
    next(error);
  }
};

const getDepartmentAnalytics = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(
      `SELECT
        c.id AS category_id,
        c.name AS department_name,
        COUNT(DISTINCT b.id) AS total_books,
        COUNT(DISTINCT CASE WHEN bb.status IN ('issued','overdue','return_requested') THEN bb.id END) AS active_borrows,
        COUNT(DISTINCT CASE WHEN bb.status = 'overdue' AND bb.return_date IS NULL THEN bb.id END) AS overdue_count,
        COALESCE(SUM(CASE WHEN fp.payment_status = 'paid' THEN fp.amount ELSE 0 END), 0) AS total_fines_collected
      FROM categories c
      LEFT JOIN books b ON b.category_id = c.id
      LEFT JOIN borrowed_books bb ON bb.book_id = b.id
      LEFT JOIN fine_payments fp ON fp.borrow_id = bb.id
      GROUP BY c.id
      ORDER BY c.name ASC;`
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

const getFineTrend = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const dateExpr = 'COALESCE(payment_date, created_at)';
    const conditions = [];
    const replacements = {};

    if (from) {
      conditions.push(`${dateExpr} >= :from`);
      replacements.from = from;
    }
    if (to) {
      conditions.push(`${dateExpr} <= :to`);
      replacements.to = to;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await sequelize.query(
      `SELECT
        DATE_FORMAT(${dateExpr}, '%Y-%m') AS month,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0) AS total_collected,
        COALESCE(SUM(CASE WHEN payment_status = 'pending' THEN amount ELSE 0 END), 0) AS total_pending
      FROM fine_payments
      ${whereClause}
      GROUP BY month
      ORDER BY month ASC;`,
      { replacements }
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

const getBorrowTrend = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const conditions = [];
    const replacements = {};

    if (from) {
      conditions.push('issue_date >= :from');
      replacements.from = from;
    }
    if (to) {
      conditions.push('issue_date <= :to');
      replacements.to = to;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await sequelize.query(
      `SELECT
        DATE_FORMAT(issue_date, '%Y-%m') AS month,
        COUNT(*) AS total_borrows
      FROM borrowed_books
      ${whereClause}
      GROUP BY month
      ORDER BY month ASC;`,
      { replacements }
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

const getTopBorrowedBooks = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(
      `SELECT
        b.title AS book_title,
        c.name AS department,
        COUNT(bb.id) AS total_borrows
      FROM borrowed_books bb
      JOIN books b ON b.id = bb.book_id
      LEFT JOIN categories c ON c.id = b.category_id
      GROUP BY b.id, c.name
      ORDER BY total_borrows DESC
      LIMIT 5;`
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

const getOverdueDetails = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(
      `SELECT
        u.name AS student_name,
        c.name AS department,
        b.title AS book_title,
        bb.due_date AS due_date,
        GREATEST(DATEDIFF(CURDATE(), bb.due_date), 0) AS days_overdue,
        COALESCE(
          (SELECT SUM(fp.amount)
           FROM fine_payments fp
           WHERE fp.borrow_id = bb.id),
          bb.fine_amount,
          0
        ) AS fine_amount
      FROM borrowed_books bb
      JOIN users u ON u.id = bb.user_id
      JOIN books b ON b.id = bb.book_id
      LEFT JOIN categories c ON c.id = b.category_id
      WHERE bb.status = 'overdue' AND bb.return_date IS NULL
      ORDER BY bb.due_date ASC;`
    );

    res.json({
      success: true,
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

const exportOverdueCsv = async (req, res, next) => {
  try {
    const [rows] = await sequelize.query(
      `SELECT
        u.name AS student_name,
        c.name AS department,
        b.title AS book_title,
        bb.due_date AS due_date,
        GREATEST(DATEDIFF(CURDATE(), bb.due_date), 0) AS days_overdue,
        COALESCE(
          (SELECT SUM(fp.amount)
           FROM fine_payments fp
           WHERE fp.borrow_id = bb.id),
          bb.fine_amount,
          0
        ) AS fine_amount
      FROM borrowed_books bb
      JOIN users u ON u.id = bb.user_id
      JOIN books b ON b.id = bb.book_id
      LEFT JOIN categories c ON c.id = b.category_id
      WHERE bb.status = 'overdue' AND bb.return_date IS NULL
      ORDER BY bb.due_date ASC;`
    );

    const csv = buildCsv(
      ['Student', 'Department', 'Book', 'Due Date', 'Days Overdue', 'Fine'],
      rows.map((row) => [
        row.student_name,
        row.department,
        row.book_title,
        row.due_date,
        row.days_overdue,
        row.fine_amount
      ])
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="overdue_report.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
};

const exportFineReportCsv = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const dateExpr = 'COALESCE(payment_date, created_at)';
    const conditions = [];
    const replacements = {};

    if (from) {
      conditions.push(`${dateExpr} >= :from`);
      replacements.from = from;
    }
    if (to) {
      conditions.push(`${dateExpr} <= :to`);
      replacements.to = to;
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await sequelize.query(
      `SELECT
        DATE_FORMAT(${dateExpr}, '%Y-%m') AS month,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0) AS total_collected,
        COALESCE(SUM(CASE WHEN payment_status = 'pending' THEN amount ELSE 0 END), 0) AS total_pending
      FROM fine_payments
      ${whereClause}
      GROUP BY month
      ORDER BY month ASC;`,
      { replacements }
    );

    const csv = buildCsv(
      ['Month', 'Total Collected', 'Total Pending'],
      rows.map((row) => [row.month, row.total_collected, row.total_pending])
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="fine_report.csv"');
    res.send(csv);
  } catch (error) {
    next(error);
  }
};

const getResourceInsights = async (req, res, next) => {
  try {
    const [overviewRows] = await sequelize.query(
      `SELECT
        COUNT(*) AS total_resources,
        COALESCE(SUM(access_count), 0) AS total_access_count,
        COUNT(CASE WHEN access_type = 'open_access' THEN 1 END) AS open_access_count,
        COUNT(CASE WHEN access_type = 'subscribed' THEN 1 END) AS subscribed_count,
        COUNT(CASE WHEN access_type = 'university_repository' THEN 1 END) AS repository_count
      FROM resources
      WHERE is_active = 1;`
    );

    const [typeRows] = await sequelize.query(
      `SELECT
        resource_type,
        COUNT(*) AS total_items,
        COALESCE(SUM(access_count), 0) AS total_access
      FROM resources
      WHERE is_active = 1
      GROUP BY resource_type
      ORDER BY total_items DESC, total_access DESC
      LIMIT 8;`
    );

    const [departmentRows] = await sequelize.query(
      `SELECT
        COALESCE(NULLIF(TRIM(department), ''), 'Unspecified') AS department,
        COUNT(*) AS total_items
      FROM resources
      WHERE is_active = 1
      GROUP BY COALESCE(NULLIF(TRIM(department), ''), 'Unspecified')
      ORDER BY total_items DESC
      LIMIT 6;`
    );

    const recentResources = await Resource.findAll({
      where: { is_active: true },
      attributes: ['id', 'title', 'resource_type', 'access_type', 'department', 'created_at', 'access_count'],
      order: [['created_at', 'DESC']],
      limit: 5
    });

    const overview = overviewRows[0] || {};

    res.json({
      success: true,
      data: {
        overview: {
          total_resources: safeNumber(overview.total_resources),
          total_access_count: safeNumber(overview.total_access_count),
          open_access_count: safeNumber(overview.open_access_count),
          subscribed_count: safeNumber(overview.subscribed_count),
          repository_count: safeNumber(overview.repository_count)
        },
        byType: typeRows,
        byDepartment: departmentRows,
        recent: recentResources
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOverview,
  getDepartmentAnalytics,
  getFineTrend,
  getBorrowTrend,
  getTopBorrowedBooks,
  getOverdueDetails,
  exportOverdueCsv,
  exportFineReportCsv,
  getResourceInsights
};
