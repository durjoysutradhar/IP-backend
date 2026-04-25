/**
 * One-time migration for Teacher role and Resource module extensions.
 * Usage: node migrate_teacher_resources.js
 */

require('dotenv').config();
const sequelize = require('./config/database');

const tableHasColumn = async (tableName, columnName) => {
  const [rows] = await sequelize.query(`SHOW COLUMNS FROM \`${tableName}\` LIKE :columnName`, {
    replacements: { columnName }
  });
  return rows.length > 0;
};

async function runMigration() {
  try {
    await sequelize.authenticate();

    // Add teacher role support in users.role enum.
    await sequelize.query(
      "ALTER TABLE users MODIFY COLUMN role ENUM('admin','student','teacher') NOT NULL DEFAULT 'student'"
    );

    if (!(await tableHasColumn('resources', 'material_type'))) {
      await sequelize.query('ALTER TABLE resources ADD COLUMN material_type VARCHAR(80) NULL AFTER department');
    }

    if (!(await tableHasColumn('resources', 'access_count'))) {
      await sequelize.query('ALTER TABLE resources ADD COLUMN access_count INT NOT NULL DEFAULT 0 AFTER is_active');
    }

    console.log('Migration completed successfully.');
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

runMigration();
