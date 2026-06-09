'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Create WithdrawalSurveys table
    await queryInterface.createTable("WithdrawalSurveys", {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
      },
      role: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      reason: {
        type: Sequelize.STRING,
        allowNull: false,
      },
      feedback: {
        type: Sequelize.TEXT,
        allowNull: true,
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

    // 2. Change courses.teacherId to be nullable
    await queryInterface.changeColumn("courses", "teacherId", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });

    // 3. Add 'retired' to enum_courses_status ENUM
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_courses_status" ADD VALUE IF NOT EXISTS 'retired';
    `).catch((err) => {
      console.warn("Adding ENUM value warning:", err.message);
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable("WithdrawalSurveys");

    await queryInterface.changeColumn("courses", "teacherId", {
      type: Sequelize.INTEGER,
      allowNull: false,
    });
  }
};
