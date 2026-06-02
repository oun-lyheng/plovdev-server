'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up (queryInterface, Sequelize) {
    await queryInterface.addIndex('refreshTokens', ['userId'], {
      name: 'refresh_tokens_user_id_idx'
    });
    await queryInterface.addIndex('otp_codes', ['userId', 'code'], {
      name: 'otp_codes_user_id_code_idx'
    });
  },

  async down (queryInterface, Sequelize) {
    await queryInterface.removeIndex('refreshTokens', 'refresh_tokens_user_id_idx');
    await queryInterface.removeIndex('otp_codes', 'otp_codes_user_id_code_idx');
  }
};
