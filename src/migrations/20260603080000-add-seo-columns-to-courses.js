'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.addColumn('courses', 'meta_title', {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn('courses', 'meta_keywords', {
      type: Sequelize.STRING,
      allowNull: true,
    });
    await queryInterface.addColumn('courses', 'meta_description', {
      type: Sequelize.TEXT,
      allowNull: true,
    });
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.removeColumn('courses', 'meta_title');
    await queryInterface.removeColumn('courses', 'meta_keywords');
    await queryInterface.removeColumn('courses', 'meta_description');
  }
};
