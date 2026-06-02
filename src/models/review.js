'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class Review extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
      this.belongsTo(models.courses, { foreignKey: 'courseId', as: 'course' });
    }
  }
  Review.init({
    rating: DataTypes.INTEGER,
    body: DataTypes.TEXT,
    userId: DataTypes.INTEGER,
    courseId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'Review',
    tableName: 'reviews',
  });
  return Review;
};