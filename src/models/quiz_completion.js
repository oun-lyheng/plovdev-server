'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class quiz_completion extends Model {
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
      this.belongsTo(models.sections, { foreignKey: 'sectionId', as: 'section' });
      this.belongsTo(models.courses, { foreignKey: 'courseId', as: 'course' });
    }
  }

  quiz_completion.init(
    {
      userId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      sectionId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      courseId: {
        type: DataTypes.INTEGER,
        allowNull: false
      },
      completedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
    },
    {
      sequelize,
      modelName: 'quiz_completion',
      tableName: 'quiz_completions',
      underscored: false
    }
  );

  return quiz_completion;
};
