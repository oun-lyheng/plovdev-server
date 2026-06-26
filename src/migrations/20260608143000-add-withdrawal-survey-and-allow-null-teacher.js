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
    // 1. Drop the surveys table
    await queryInterface.dropTable("WithdrawalSurveys");

    // 2. Query for an admin user to assign orphaned courses to
    const admins = await queryInterface.sequelize.query(
      `SELECT id FROM "Users" WHERE role = 'admin' LIMIT 1;`,
      { type: queryInterface.sequelize.QueryTypes.SELECT }
    );

    let fallbackUserId = null;
    if (admins && admins.length > 0) {
      fallbackUserId = admins[0].id;
    } else {
      // Fallback to any user if no admin exists
      const users = await queryInterface.sequelize.query(
        `SELECT id FROM "Users" LIMIT 1;`,
        { type: queryInterface.sequelize.QueryTypes.SELECT }
      );
      if (users && users.length > 0) {
        fallbackUserId = users[0].id;
      }
    }

    // 3. Update courses where teacherId is null to fallbackUserId
    if (fallbackUserId) {
      await queryInterface.sequelize.query(
        `UPDATE "courses" SET "teacherId" = ${fallbackUserId} WHERE "teacherId" IS NULL;`
      );
    }

    // 4. Safely restore the NOT NULL constraint
    await queryInterface.changeColumn("courses", "teacherId", {
      type: Sequelize.INTEGER,
      allowNull: false,
    });
  }
};
