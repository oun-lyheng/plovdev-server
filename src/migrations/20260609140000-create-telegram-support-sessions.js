"use strict";
/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("TelegramSupportSessions", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      user_chat_id: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      admin_message_id: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
      },
    });

    // Add indexes for quick lookups since we query by admin_message_id
    await queryInterface.addIndex("TelegramSupportSessions", ["admin_message_id"]);
  },
  async down(queryInterface) {
    await queryInterface.dropTable("TelegramSupportSessions");
  },
};
