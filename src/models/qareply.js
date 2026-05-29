'use strict';
const {
  Model
} = require('sequelize');
module.exports = (sequelize, DataTypes) => {
  class QaReply extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      this.belongsTo(models.QaPost, { foreignKey: 'postId', as: 'post' });
      this.belongsTo(models.Users, { foreignKey: 'userId', as: 'user' });
    }
  }
  QaReply.init({
    body: DataTypes.TEXT,
    postId: DataTypes.INTEGER,
    userId: DataTypes.INTEGER
  }, {
    sequelize,
    modelName: 'QaReply',
  });
  return QaReply;
};