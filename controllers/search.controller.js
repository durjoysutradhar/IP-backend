/**
 * Search Controller
 * Public landing-page search across books and digital resources.
 */

const { Op } = require('sequelize');
const {
  Book,
  Category,
  Resource,
  Note,
  User,
  BorrowedBook
} = require('../models');

const RESOURCE_GROUPS = {
  research_paper: 'Research Papers',
  ebook: 'eBooks',
  journal: 'Journals',
  thesis: 'Thesis',
  lecture_notes: 'Lecture Notes',
  faculty_publication: 'University Repository Materials'
};

const toSafeDescription = (text, fallback = 'No description available.') => {
  if (!text || typeof text !== 'string') {
    return fallback;
  }
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
};

const buildBooksWhereClause = (keyword) => ({
  [Op.or]: [
    { title: { [Op.like]: `%${keyword}%` } },
    { author: { [Op.like]: `%${keyword}%` } },
    { isbn: { [Op.like]: `%${keyword}%` } },
    { description: { [Op.like]: `%${keyword}%` } }
  ]
});

const buildResourcesWhereClause = (keyword) => ({
  is_active: true,
  [Op.or]: [
    { title: { [Op.like]: `%${keyword}%` } },
    { author_source: { [Op.like]: `%${keyword}%` } },
    { description: { [Op.like]: `%${keyword}%` } },
    { department: { [Op.like]: `%${keyword}%` } },
    { material_type: { [Op.like]: `%${keyword}%` } }
  ]
});

const searchPublicCatalogue = async (req, res, next) => {
  try {
    const keyword = (req.query.q || '').trim();

    if (keyword.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please provide at least 2 characters for search.'
      });
    }

    const [books, resources] = await Promise.all([
      Book.findAll({
        where: buildBooksWhereClause(keyword),
        include: [{
          model: Category,
          as: 'category',
          attributes: ['id', 'name']
        }],
        order: [['title', 'ASC']],
        limit: 30
      }),
      Resource.findAll({
        where: buildResourcesWhereClause(keyword),
        order: [['created_at', 'DESC']],
        limit: 60
      })
    ]);

    const groupedResults = {
      books: books.map((book) => ({
        id: book.id,
        title: book.title,
        author: book.author,
        resourceType: 'Book',
        group: 'Books',
        description: toSafeDescription(book.description, book.category ? `Category: ${book.category.name}` : 'Library catalogue entry'),
        requiresLogin: false,
        accessType: 'catalogue',
        openUrl: null
      })),
      researchPapers: [],
      ebooks: [],
      journals: [],
      thesis: [],
      lectureNotes: [],
      universityRepositoryMaterials: []
    };

    resources.forEach((resource) => {
      const mappedResult = {
        id: resource.id,
        title: resource.title,
        author: resource.author_source,
        resourceType: resource.resource_type,
        group: RESOURCE_GROUPS[resource.resource_type] || 'University Repository Materials',
        description: toSafeDescription(resource.description, 'Digital resource available in EduLibrary'),
        requiresLogin: resource.access_type !== 'open_access',
        accessType: resource.access_type,
        openUrl: resource.external_link || resource.file_url || null
      };

      if (resource.resource_type === 'research_paper') groupedResults.researchPapers.push(mappedResult);
      else if (resource.resource_type === 'ebook') groupedResults.ebooks.push(mappedResult);
      else if (resource.resource_type === 'journal') groupedResults.journals.push(mappedResult);
      else if (resource.resource_type === 'thesis') groupedResults.thesis.push(mappedResult);
      else if (resource.resource_type === 'lecture_notes') groupedResults.lectureNotes.push(mappedResult);
      else groupedResults.universityRepositoryMaterials.push(mappedResult);
    });

    const total = Object.values(groupedResults).reduce((acc, items) => acc + items.length, 0);

    res.json({
      success: true,
      data: {
        keyword,
        total,
        groupedResults
      }
    });
  } catch (error) {
    next(error);
  }
};

const getPublicStatistics = async (req, res, next) => {
  try {
    const [
      totalBooks,
      totalUsers,
      totalActiveResources,
      totalApprovedNotes,
      activeBorrowings
    ] = await Promise.all([
      Book.count(),
      User.count({
        where: {
          role: {
            [Op.in]: ['student', 'teacher']
          }
        }
      }),
      Resource.count({
        where: {
          is_active: true
        }
      }),
      Note.count({
        where: {
          approved: true
        }
      }),
      BorrowedBook.count({
        where: {
          status: {
            // Active borrowings exclude lost/closed lifecycle states.
            [Op.in]: ['issued', 'overdue', 'return_requested']
          }
        }
      })
    ]);

    res.json({
      success: true,
      data: {
        books: totalBooks,
        users: totalUsers,
        resources: totalActiveResources + totalApprovedNotes,
        activeBorrowings
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  searchPublicCatalogue,
  getPublicStatistics
};
