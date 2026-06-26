'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class JobApplication extends Model {
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'applicant' });
      this.belongsTo(models.JobListing, { foreignKey: 'jobId', as: 'job' });
    }
  }

  JobApplication.init({
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    jobId: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    fullName: {
      type: DataTypes.STRING,
      allowNull: false
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: false
    },
    cvUrl: {
      type: DataTypes.STRING,
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM('Under Review', 'Shortlisted', 'Interview', 'Offer Sent', 'Rejected'),
      defaultValue: 'Under Review',
      allowNull: false
    }
  }, {
    sequelize,
    modelName: 'JobApplication',
    tableName: 'JobApplications'
  });

  return JobApplication;
};
