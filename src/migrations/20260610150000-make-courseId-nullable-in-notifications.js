'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('admin_notifications', 'courseId', {
      type: Sequelize.INTEGER,
      allowNull: true,
      references: {
        model: 'courses',
        key: 'id'
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
    // Add raw SQL to guarantee that the NOT NULL constraint is dropped in PostgreSQL
    await queryInterface.sequelize.query('ALTER TABLE "admin_notifications" ALTER COLUMN "courseId" DROP NOT NULL');
  },

  async down(queryInterface, Sequelize) {
    // To roll back, we make it NOT NULL again.
    // Note: If any records have NULL in the database, rollback might fail, which is expected.
    await queryInterface.changeColumn('admin_notifications', 'courseId', {
      type: Sequelize.INTEGER,
      allowNull: false,
      references: {
        model: 'courses',
        key: 'id'
      },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE'
    });
  }
};
