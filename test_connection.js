const sequelize = require('./config/database');

async function testConnection() {
  try {
    await sequelize.authenticate();
    console.log('✅ DATABASE CONNECTION SUCCESSFUL!');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Database: edulibrary');
    console.log('Host: localhost');
    console.log('Port: 3306');
    console.log('User: root');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✓ Connection is ready!');
    console.log('You can now start the server with: npm run dev');
    process.exit(0);
  } catch (error) {
    console.error('❌ DATABASE CONNECTION FAILED!');
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.error('Error:', error.message);
    console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.error('\nPlease check:');
    console.error('1. MySQL is running');
    console.error('2. Password is correct: 1711408535');
    console.error('3. Database "edulibrary" exists');
    process.exit(1);
  }
}

testConnection();
