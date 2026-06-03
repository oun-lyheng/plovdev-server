'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Index on token column for fast refresh token lookups
    await queryInterface.addIndex('refreshTokens', ['token'], {
      name: 'refresh_tokens_token_idx',
      unique: true,
    });

    // Index on expireAt for fast cleanup of expired tokens
    await queryInterface.addIndex('refreshTokens', ['expireAt'], {
      name: 'refresh_tokens_expire_at_idx',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeIndex('refreshTokens', 'refresh_tokens_token_idx');
    await queryInterface.removeIndex('refreshTokens', 'refresh_tokens_expire_at_idx');
  },
};
