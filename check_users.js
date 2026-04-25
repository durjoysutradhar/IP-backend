const { User } = require('./models');

async function checkUsers() {
  try {
    const users = await User.findAll({
      where: { role: 'student' },
      attributes: ['id', 'name', 'email', 'department'],
      raw: true
    });
    
    console.log('\n=== All Student Accounts ===');
    users.forEach(u => {
      console.log(`ID: ${u.id} | Name: ${u.name} | Email: ${u.email} | Dept: "${u.department}"`);
    });
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

checkUsers();
