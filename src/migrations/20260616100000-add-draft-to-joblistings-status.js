'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // In PostgreSQL, ADD VALUE cannot run inside a transaction in older versions, 
    // but in newer versions it can run inside transactions except when the enum is used.
    // To be completely safe and avoid transaction errors, we just execute raw SQL.
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_jobListings_status" ADD VALUE IF NOT EXISTS 'draft';
    `);
  },

  down: async (queryInterface, Sequelize) => {
    // Note: Removing an enum value is not directly supported by PostgreSQL ALTER TYPE.
    // It requires dropping/recreating the enum type and altering the column.
    // Typically, in production rollback, we can leave the value in the enum definition.
    console.log('Rollback of ADD VALUE is not supported. Leaving "draft" in enum definition.');
  }
};
