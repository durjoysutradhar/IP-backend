const { User, Book, Category, sequelize } = require('./models');
const { Op } = require('sequelize');

async function test() {
  try {
    // Test with CE department
    const testDept = 'CE';
    console.log('\n=== Testing Recommendation Query ===');
    console.log('Department:', testDept);
    
    // Check categories
    const categories = await Category.findAll({ 
      where: { name: testDept },
      raw: true 
    });
    console.log('\nCategories matching CE:', JSON.stringify(categories, null, 2));
    
    // Check books in CE category
    const books = await Book.findAll({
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
          name: testDept
        }
      }],
      order: [[sequelize.literal('borrow_count'), 'DESC']],
      limit: 5
    });
    
    console.log('\nBooks found for CE department:', books.length);
    books.forEach(b => {
      console.log('-', b.title, '| Category:', b.category?.name, '| Borrow count:', b.get('borrow_count'));
    });
    
    // Now test CSE
    console.log('\n\n=== Testing CSE Department ===');
    const cseBooks = await Book.findAll({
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
          name: 'CSE'
        }
      }],
      order: [[sequelize.literal('borrow_count'), 'DESC']],
      limit: 5
    });
    
    console.log('Books found for CSE department:', cseBooks.length);
    cseBooks.forEach(b => {
      console.log('-', b.title, '| Category:', b.category?.name, '| Borrow count:', b.get('borrow_count'));
    });
    
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

test();
