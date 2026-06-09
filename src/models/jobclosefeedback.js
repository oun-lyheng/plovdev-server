'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class JobCloseFeedback extends Model {
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
    }
  }

  JobCloseFeedback.init({
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jobId: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    jobTitle: {
      type: DataTypes.STRING,
      allowNull: true
    },
    reason: {
      type: DataTypes.STRING,
      allowNull: false
    },
    satisfactionRating: {
      type: DataTypes.INTEGER,
      allowNull: true
    },
    missingQualifications: {
      type: DataTypes.JSONB,
      allowNull: true
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    sequelize,
    modelName: 'JobCloseFeedback',
    tableName: 'JobCloseFeedbacks'
  });

  return JobCloseFeedback;
};
