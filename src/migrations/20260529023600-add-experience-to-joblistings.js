'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('jobListings');
    if (!tableInfo.experience) {
      await queryInterface.addColumn('jobListings', 'experience', {
        type: Sequelize.STRING,
        allowNull: true
      });
    }
  },

  async down(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('jobListings');
    if (tableInfo.experience) {
      await queryInterface.removeColumn('jobListings', 'experience');
    }
  }
};
