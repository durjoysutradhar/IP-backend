const { app, initializeDatabase } = require('../server');

module.exports = async function vercelHandler(req, res) {
  try {
    await initializeDatabase();
    return app(req, res);
  } catch (error) {
    console.error('Serverless initialization error:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Server initialization failed',
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};
