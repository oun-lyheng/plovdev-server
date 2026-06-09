'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add indexes on foreign keys to improve performance
    await queryInterface.addIndex('sections', ['courseId']);
    await queryInterface.addIndex('lessons', ['sectionId']);
    await queryInterface.addIndex('enrollments', ['userId']);
    await queryInterface.addIndex('enrollments', ['courseId']);
    await queryInterface.addIndex('payments', ['userId']);
    await queryInterface.addIndex('payments', ['courseId']);
    await queryInterface.addIndex('course_progresses', ['userId']);
    await queryInterface.addIndex('course_progresses', ['courseId']);
  },

  down: async (queryInterface, Sequelize) => {
    // Remove indexes on rollback
    await queryInterface.removeIndex('sections', ['courseId']);
    await queryInterface.removeIndex('lessons', ['sectionId']);
    await queryInterface.removeIndex('enrollments', ['userId']);
    await queryInterface.removeIndex('enrollments', ['courseId']);
    await queryInterface.removeIndex('payments', ['userId']);
    await queryInterface.removeIndex('payments', ['courseId']);
    await queryInterface.removeIndex('course_progresses', ['userId']);
    await queryInterface.removeIndex('course_progresses', ['courseId']);
  }
};
