/**
 * Resource Model
 * Represents digital library resources (files and external links)
 */

const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Resource = sequelize.define('Resource', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: {
        msg: 'Resource title is required'
      }
    }
  },
  author_source: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      notEmpty: {
        msg: 'Author or source is required'
      }
    }
  },
  resource_type: {
    type: DataTypes.ENUM(
      'research_paper',
      'ebook',
      'journal',
      'thesis',
      'lecture_notes',
      'faculty_publication'
    ),
    allowNull: false
  },
  access_type: {
    type: DataTypes.ENUM('open_access', 'subscribed', 'university_repository'),
    allowNull: false
  },
  department: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  material_type: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  external_link: {
    type: DataTypes.STRING(500),
    allowNull: true,
    validate: {
      isUrl: {
        msg: 'External link must be a valid URL'
      }
    }
  },
  file_url: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  file_name: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  created_by: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  access_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'resources',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

module.exports = Resource;
