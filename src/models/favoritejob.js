'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class FavoriteJob extends Model {
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
      this.belongsTo(models.JobListing, { foreignKey: 'jobId', as: 'job' });
    }
  }

  FavoriteJob.init({
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jobId: {
      type: DataTypes.INTEGER,
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'FavoriteJob',
    tableName: 'FavoriteJobs'
  });

  return FavoriteJob;
};
