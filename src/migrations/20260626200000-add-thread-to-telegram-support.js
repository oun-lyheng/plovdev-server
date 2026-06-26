"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("TelegramSupportSessions", "message_thread_id", {
      type: Sequelize.STRING,
      allowNull: true,
    });

    await queryInterface.addColumn("TelegramSupportSessions", "is_active", {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    });

    // Add index for fast thread lookup
    await queryInterface.addIndex("TelegramSupportSessions", ["message_thread_id"]);
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn("TelegramSupportSessions", "message_thread_id");
    await queryInterface.removeColumn("TelegramSupportSessions", "is_active");
  },
};
