'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Add missing indexes on foreign keys to optimize query performance
    await queryInterface.addIndex('reviews', ['userId']);
    await queryInterface.addIndex('reviews', ['courseId']);
    await queryInterface.addIndex('QaPosts', ['lessonId']);
    await queryInterface.addIndex('QaPosts', ['userId']);
    await queryInterface.addIndex('QaReplies', ['postId']);
    await queryInterface.addIndex('QaReplies', ['userId']);
    await queryInterface.addIndex('Wishlists', ['courseId']);
  },

  down: async (queryInterface, Sequelize) => {
    // Rollback the added indexes
    await queryInterface.removeIndex('reviews', ['userId']);
    await queryInterface.removeIndex('reviews', ['courseId']);
    await queryInterface.removeIndex('QaPosts', ['lessonId']);
    await queryInterface.removeIndex('QaPosts', ['userId']);
    await queryInterface.removeIndex('QaReplies', ['postId']);
    await queryInterface.removeIndex('QaReplies', ['userId']);
    await queryInterface.removeIndex('Wishlists', ['courseId']);
  }
};
