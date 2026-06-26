'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class TelegramSupportSession extends Model {
    static associate(models) {
      // No associations needed for this mapping model
    }
  }

  TelegramSupportSession.init({
    user_chat_id: {
      type: DataTypes.STRING,
      allowNull: false
    },
    admin_message_id: {
      type: DataTypes.STRING,
      allowNull: false
    },
    message_thread_id: {
      type: DataTypes.STRING,
      allowNull: true
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    }
  }, {
    sequelize,
    modelName: 'TelegramSupportSession',
    tableName: 'TelegramSupportSessions',
  });

  return TelegramSupportSession;
};
