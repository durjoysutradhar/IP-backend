/**
 * Seed demo teacher account and teacher-uploaded materials.
 * Usage: node seed_teacher_data.js
 */

require('dotenv').config();
const { sequelize, User, Resource } = require('./models');

const DEMO_TEACHER = {
  name: 'Dr. Rahman',
  email: 'teacher@library.com',
  password: 'teacher123',
  role: 'teacher',
  department: 'Computer Science and Engineering'
};

const TEACHER_MATERIALS = [
  {
    title: 'Compiler Design Lecture Notes - Midterm Set',
    department: 'Computer Science and Engineering',
    material_type: 'lecture_notes',
    description: 'Focused lecture notes for lexical analysis, parsing, and intermediate code generation.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Operating Systems Course Slides - Process Management',
    department: 'Computer Science and Engineering',
    material_type: 'course_slides',
    description: 'Slides covering process lifecycle, scheduling algorithms, and synchronization.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Digital Electronics Lab Manual',
    department: 'Electrical and Electronic Engineering',
    material_type: 'lab_manual',
    description: 'Practical lab exercises with circuit diagrams and verification steps.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Research Methods Study Guide',
    department: 'Civil Engineering',
    material_type: 'study_guide',
    description: 'Study guide for research methodology, data gathering, and report writing.',
    external_link: 'https://library.cuet.ac.bd/'
  },
  {
    title: 'Advanced Reading Material - Embedded Systems',
    department: 'Computer Science and Engineering',
    material_type: 'reading_material',
    description: 'Curated reading references for real-time systems and embedded architecture.',
    external_link: 'https://library.cuet.ac.bd/'
  }
];

async function seedTeacherData() {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });

    let teacher = await User.findOne({ where: { email: DEMO_TEACHER.email } });

    if (!teacher) {
      teacher = await User.create(DEMO_TEACHER);
      console.log('Created demo teacher account.');
    } else {
      teacher.name = DEMO_TEACHER.name;
      teacher.role = 'teacher';
      teacher.department = DEMO_TEACHER.department;
      teacher.password = DEMO_TEACHER.password;
      await teacher.save();
      console.log('Updated existing demo teacher account.');
    }

    let createdCount = 0;
    let updatedCount = 0;

    for (const material of TEACHER_MATERIALS) {
      const [record, created] = await Resource.findOrCreate({
        where: {
          title: material.title,
          created_by: teacher.id,
          access_type: 'university_repository',
          resource_type: 'lecture_notes'
        },
        defaults: {
          title: material.title,
          author_source: teacher.name,
          resource_type: 'lecture_notes',
          access_type: 'university_repository',
          department: material.department,
          material_type: material.material_type,
          description: material.description,
          external_link: material.external_link,
          file_url: null,
          file_name: null,
          created_by: teacher.id,
          is_active: true,
          access_count: 0
        }
      });

      if (created) {
        createdCount += 1;
      } else {
        record.author_source = teacher.name;
        record.department = material.department;
        record.material_type = material.material_type;
        record.description = material.description;
        record.external_link = material.external_link;
        record.is_active = true;
        await record.save();
        updatedCount += 1;
      }
    }

    console.log('Teacher data seeding completed.');
    console.log('Login credentials:');
    console.log(`  Email: ${DEMO_TEACHER.email}`);
    console.log(`  Password: ${DEMO_TEACHER.password}`);
    console.log(`Materials created: ${createdCount}`);
    console.log(`Materials updated: ${updatedCount}`);
  } catch (error) {
    console.error('Failed to seed teacher data:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

seedTeacherData();
