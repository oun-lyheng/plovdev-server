'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class course_progress extends Model {
    static associate(models) {
      this.belongsTo(models.Users, {foreignKey:"userId" , as : "user"})
      this.belongsTo(models.courses , {foreignKey:"courseId" , as : "course"})
    }
  }

  course_progress.init({
    total_lessons: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    completed_lessons: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    // DECIMAL(6,2) supports 0.00–100.00 (0–100 scale used throughout the app)
    // Original DECIMAL(5,4) only went up to 9.9999 — caused DB errors at any progress > 9%
    percentage: {
      type: DataTypes.DECIMAL(6, 2),
      defaultValue: 0.00,
    },
    is_completed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    last_accessed: DataTypes.DATE,
    complete_at: DataTypes.DATE,
    userId: DataTypes.INTEGER,
    courseId: DataTypes.INTEGER,
    lastLessonId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'course_progress',
    tableName: 'course_progresses', // Ensures it matches your migration table name
    underscored: false, // Set to true if you prefer snake_case columns in DB
  });

  return course_progress;
};
