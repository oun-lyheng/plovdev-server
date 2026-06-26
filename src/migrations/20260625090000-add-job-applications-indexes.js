'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Add missing indexes on JobApplications foreign keys to optimize querying applications
    await queryInterface.addIndex('JobApplications', ['userId'], {
      name: 'job_applications_user_id_idx',
    });
    await queryInterface.addIndex('JobApplications', ['jobId'], {
      name: 'job_applications_job_id_idx',
    });

    // Add missing index on payments.transaction_id to optimize webhook and status checks
    await queryInterface.addIndex('payments', ['transaction_id'], {
      name: 'payments_transaction_id_idx',
    });
  },

  async down(queryInterface, Sequelize) {
    // Remove the added indexes on rollback
    await queryInterface.removeIndex('JobApplications', 'job_applications_user_id_idx');
    await queryInterface.removeIndex('JobApplications', 'job_applications_job_id_idx');
    await queryInterface.removeIndex('payments', 'payments_transaction_id_idx');
  }
};
