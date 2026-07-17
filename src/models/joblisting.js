'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class JobListing extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.hasMany(models.FavoriteJob, { foreignKey: 'jobId', as: 'favorites' });
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'creator' });
      this.hasMany(models.JobApplication, { foreignKey: 'jobId', as: 'applications' });
    }
  }
  JobListing.init({
    company_name: DataTypes.STRING,
    hr_name: DataTypes.STRING,
    title: DataTypes.STRING,
    emp_type: DataTypes.STRING,
    description: DataTypes.TEXT,
    location: DataTypes.STRING,
    salary_min: DataTypes.DECIMAL(10, 2),
    salary_max: DataTypes.DECIMAL(10, 2),
    skills: DataTypes.JSONB,
    experience: DataTypes.STRING,
    contact_email: DataTypes.STRING,
    apply: DataTypes.STRING,
    source: DataTypes.STRING,
    applicants: DataTypes.INTEGER,
    rejectedAt: DataTypes.DATE,
    publishedAt: DataTypes.DATE,
    rejected_reason: DataTypes.TEXT,
    expired_notified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    status: {
      type: DataTypes.ENUM("draft", "pending review", "published", "rejected"),
      defaultValue: 'pending review'
    },
    open_positions: DataTypes.INTEGER,
    company_logo: DataTypes.STRING,
    expires_at: DataTypes.DATE,
    userId: {
      type: DataTypes.INTEGER,
      references: {
        model: 'Users',
        key: 'id'
      }
    }
  }, {
    sequelize,
    modelName: 'JobListing',
    tableName: 'jobListings',
  });
  return JobListing;
};