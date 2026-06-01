'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class QaPost extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
      this.belongsTo(models.lessons, { foreignKey: 'lessonId', as: 'lesson' });
      this.hasMany(models.QaReply, { foreignKey: 'postId', as: 'replies' });
    }
  }
  QaPost.init({
    body: DataTypes.TEXT,
    is_answered: DataTypes.BOOLEAN,
    lessonId: DataTypes.INTEGER,
    userId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'QaPost',
  });
  return QaPost;
};