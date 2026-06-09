'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class WithdrawalSurvey extends Model {
    static associate(models) {
      // Intentionally decoupled from Users table to keep surveys anonymous
      // and persistent after user deletion.
    }
  }

  WithdrawalSurvey.init({
    role: {
      type: DataTypes.STRING,
      allowNull: false
    },
    reason: {
      type: DataTypes.STRING,
      allowNull: false
    },
    feedback: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    sequelize,
    modelName: 'WithdrawalSurvey',
    tableName: 'WithdrawalSurveys'
  });

  return WithdrawalSurvey;
};
