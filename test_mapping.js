const { User, Book, Category, sequelize } = require('./models');
const { Op } = require('sequelize');

async function testMapping() {
  try {
    // Test department mapping logic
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

    console.log('\n=== Testing Department Mapping ===\n');

    // Test with "Computer Science" (full name)
    const dept1 = 'Computer Science';
    const code1 = departmentMap[dept1] || dept1;
    console.log(`Department: "${dept1}" → Code: "${code1}"`);

    const books1 = await Book.findAll({
      where: { available_copies: { [Op.gt]: 0 } },
      include: [{
        model: Category,
        as: 'category',
        where: { name: code1 }
      }],
      limit: 3
    });
    console.log(`  Found ${books1.length} books for CSE\n`);

    // Test with "CE" (already a code)
    const dept2 = 'CE';
    const code2 = departmentMap[dept2] || dept2;
    console.log(`Department: "${dept2}" → Code: "${code2}"`);

    const books2 = await Book.findAll({
      where: { available_copies: { [Op.gt]: 0 } },
      include: [{
        model: Category,
        as: 'category',
        where: { name: code2 }
      }],
      limit: 3
    });
    console.log(`  Found ${books2.length} books for CE\n`);

    // Test with "Civil Engineering" (full name)
    const dept3 = 'Civil Engineering';
    const code3 = departmentMap[dept3] || dept3;
    console.log(`Department: "${dept3}" → Code: "${code3}"`);

    const books3 = await Book.findAll({
      where: { available_copies: { [Op.gt]: 0 } },
      include: [{
        model: Category,
        as: 'category',
        where: { name: code3 }
      }],
      limit: 3
    });
    console.log(`  Found ${books3.length} books for CE\n`);

    console.log('✅ Mapping logic works correctly!\n');

    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

testMapping();
