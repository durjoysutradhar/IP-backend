/**
 * EduLibrary Backend Server
 * Main entry point for the application
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('node:path');
const os = require('node:os');

// Import database connection
const sequelize = require('./config/database');

// Import routes
const authRoutes = require('./routes/auth.routes');
const bookRoutes = require('./routes/book.routes');
const categoryRoutes = require('./routes/category.routes');
const userRoutes = require('./routes/user.routes');
const borrowRoutes = require('./routes/borrow.routes');
const noteRoutes = require('./routes/note.routes');
const reportRoutes = require('./routes/report.routes');
const fineRoutes = require('./routes/fine.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const resourceRoutes = require('./routes/resource.routes');
const searchRoutes = require('./routes/search.routes');
const noticeRoutes = require('./routes/notice.routes');

// Import error handling middleware
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;
let dbInitPromise;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Static files for uploaded files in serverless temp storage
app.use('/uploads', express.static(path.join(os.tmpdir(), 'uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/borrow', borrowRoutes);
app.use('/api/notes', noteRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/fine', fineRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/notices', noticeRoutes);

// Root route for basic deployment checks
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'EduLibrary API is running'
  });
});

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'EduLibrary API is running' });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Initialize DB once and reuse across serverless invocations.
const initializeDatabase = async () => {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await sequelize.authenticate();
      console.log('✓ Database connection established successfully');

      // Optional sync for local dev only. Avoid schema sync in production/serverless.
      if (process.env.DB_SYNC === 'true') {
        await sequelize.sync({ alter: false });
        console.log('✓ Database models synchronized');
      }
    })().catch((error) => {
      // Reset promise so future attempts can retry after a failed init.
      dbInitPromise = null;
      throw error;
    });
  }

  return dbInitPromise;
};

// Database connection and server start (local runtime)
const startServer = async () => {
  try {
    await initializeDatabase();

    // Start server
    app.listen(PORT, () => {
      console.log(`✓ Server is running on port ${PORT}`);
      console.log(`✓ Environment: ${process.env.NODE_ENV}`);
    });
  } catch (error) {
    console.error('✗ Unable to start server:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = {
  app,
  initializeDatabase,
  startServer
};
