"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class lessons extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      this.belongsTo(models.sections, {
        foreignKey: "sectionId",
        as: "section",
      });
    }
  }
  lessons.init(
    {
      title: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      videoUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        get() {
          const rawValue = this.getDataValue("videoUrl");
          if (!rawValue) return null;
          if (rawValue.includes("/video/upload/") && !rawValue.includes("/f_auto,q_auto/")) {
            return rawValue.replace("/video/upload/", "/video/upload/f_auto,q_auto/");
          }
          return rawValue;
        }
      },
      videoPublicId: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      duration_secs: {
        type: DataTypes.INTEGER,
        allowNull: true,
        defaultValue: 0,
      },
      is_free_preview: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
      position: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      sectionId: {
        type: DataTypes.INTEGER,
        allowNull: false,
        references: {
          model: "sections",
          key: "id",
        },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
    },
    {
      sequelize,
      modelName: "lessons",
    },
  );
  return lessons;
};
