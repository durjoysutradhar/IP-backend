/**
 * Seed script for digital resources module
 * Usage: node seed_resources.js
 */

require('dotenv').config();
const { sequelize, User, Resource } = require('./models');

const SAMPLE_RESOURCES = [
  {
    title: 'Foundations of Machine Learning in Higher Education',
    author_source: 'Open Research Archive',
    resource_type: 'research_paper',
    access_type: 'open_access',
    department: 'Computer Science and Engineering',
    description: 'A survey paper on practical machine learning use-cases in university systems.',
    external_link: 'https://arxiv.org/abs/2001.00001'
  },
  {
    title: 'Introduction to Data Structures - Free eBook',
    author_source: 'Open Textbook Library',
    resource_type: 'ebook',
    access_type: 'open_access',
    department: 'Computer Science and Engineering',
    description: 'Beginner-friendly eBook covering lists, trees, graphs, and complexity basics.',
    external_link: 'https://open.umn.edu/opentextbooks/'
  },
  {
    title: 'Public Journal of Sustainable Engineering',
    author_source: 'DOAJ',
    resource_type: 'journal',
    access_type: 'open_access',
    department: 'Civil Engineering',
    description: 'Open journal featuring sustainability research in engineering disciplines.',
    external_link: 'https://doaj.org/'
  },
  {
    title: 'IEEE Transactions on Software Engineering Collection',
    author_source: 'IEEE Xplore',
    resource_type: 'journal',
    access_type: 'subscribed',
    department: 'Computer Science and Engineering',
    description: 'Subscribed university access to peer-reviewed software engineering journals.',
    external_link: 'https://ieeexplore.ieee.org/'
  },
  {
    title: 'ACM Digital Library - Human Computer Interaction Bundle',
    author_source: 'ACM Digital Library',
    resource_type: 'research_paper',
    access_type: 'subscribed',
    department: 'Computer Science and Engineering',
    description: 'Curated HCI papers available through institutional subscription.',
    external_link: 'https://dl.acm.org/'
  },
  {
    title: 'Springer eBook Series - Applied Thermodynamics',
    author_source: 'SpringerLink',
    resource_type: 'ebook',
    access_type: 'subscribed',
    department: 'Mechanical Engineering',
    description: 'University subscribed eBook volume for advanced thermodynamics coursework.',
    external_link: 'https://link.springer.com/'
  },
  {
    title: 'CUET Thesis Archive 2024 - AI and Robotics',
    author_source: 'CUET Repository',
    resource_type: 'thesis',
    access_type: 'university_repository',
    department: 'Computer Science and Engineering',
    description: 'Internal repository index of CUET theses focused on AI and robotics projects.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Signals and Systems Lecture Notes - Spring Term',
    author_source: 'Department of EEE',
    resource_type: 'lecture_notes',
    access_type: 'university_repository',
    department: 'Electrical and Electronic Engineering',
    description: 'Faculty-curated lecture notes for undergraduate signals and systems.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Faculty Publication Digest - Smart Infrastructure',
    author_source: 'CUET Faculty Board',
    resource_type: 'faculty_publication',
    access_type: 'university_repository',
    department: 'Civil Engineering',
    description: 'Internal digest of recent faculty publications on smart infrastructure.',
    external_link: 'https://library.cuet.ac.bd/'
  }
];

async function seedResources() {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });

    const creator =
      (await User.findOne({ where: { role: 'admin' }, attributes: ['id', 'name', 'email'] })) ||
      (await User.findOne({ attributes: ['id', 'name', 'email'] }));

    if (!creator) {
      throw new Error('No user found in database. Create at least one user first.');
    }

    let createdCount = 0;
    let existingCount = 0;

    for (const resource of SAMPLE_RESOURCES) {
      const [record, created] = await Resource.findOrCreate({
        where: {
          title: resource.title,
          access_type: resource.access_type
        },
        defaults: {
          ...resource,
          created_by: creator.id,
          is_active: true
        }
      });

      if (created) {
        createdCount += 1;
      } else {
        existingCount += 1;

        record.author_source = resource.author_source;
        record.resource_type = resource.resource_type;
        record.department = resource.department;
        record.description = resource.description;
        record.external_link = resource.external_link;
        record.is_active = true;
        await record.save();
      }
    }

    console.log('Resource seeding completed.');
    console.log(`Creator user: ${creator.name} (${creator.email})`);
    console.log(`Created: ${createdCount}`);
    console.log(`Updated existing: ${existingCount}`);
  } catch (error) {
    console.error('Failed to seed resources:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seedResources();
