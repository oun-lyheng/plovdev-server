"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class UploadJob extends Model {
    static associate(models) {
      // No FK constraints needed — we store userId/courseId as plain integers
      // to keep the model lightweight and independent of cascade rules
    }
  }

  UploadJob.init(
    {
      id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
      },
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      courseId: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      // pending | processing | done | failed
      status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "pending",
      },
      // 0–100
      progress: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      // Current step label or error message
      message: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      sequelize,
      modelName: "UploadJob",
      tableName: "UploadJobs",
    }
  );

  return UploadJob;
};
