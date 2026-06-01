'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('FavoriteJobs', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER
      },
      userId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'Users',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      jobId: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: {
          model: 'jobListings',
          key: 'id'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });

    // ADD COMPOSITE UNIQUE CONSTRAINT
    await queryInterface.addConstraint('FavoriteJobs', {
      fields: ['userId', 'jobId'],
      type: 'unique',
      name: 'unique_user_job_favorite'
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeConstraint('FavoriteJobs', 'unique_user_job_favorite');
    await queryInterface.dropTable('FavoriteJobs');
  }
};
