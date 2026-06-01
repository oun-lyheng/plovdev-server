'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class sections extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      this.belongsTo(models.courses, {
        foreignKey: 'courseId',
        as: 'course'
      });
      this.hasMany(models.lessons, {
        foreignKey: 'sectionId',
        as: 'lessons'
      });
      // A section can have one quiz attached to it (sectionId on Quiz table)
      // sectionId = null on Quiz means it is a final course-level quiz (not section-level)
      this.hasOne(models.Quiz, {
        foreignKey: 'sectionId',
        as: 'quiz'
      });
    }
  }
  sections.init({
    title  : {
      type: DataTypes.STRING,
      allowNull: false
    },
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    courseId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'courses',
        key: 'id'
      },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE'
    }
  }, {
    sequelize,
    modelName: 'sections',
  });
  return sections;
};