"use strict";
const { Model } = require("sequelize");
module.exports = (sequelize, DataTypes) => {
  class enrollments extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      // define association here
      this.belongsTo(models.Users, {
        foreignKey: "userId",
        as: "user",
      });

      this.belongsTo(models.courses, {
        foreignKey: "courseId",
        as: "course",
      });

      this.belongsTo(models.payments, {
        foreignKey: "paymentId",
        as: "payment",
      });
    }
  }
  enrollments.init(
    {
      enrollmentAt: DataTypes.DATE,
      isCompleted: DataTypes.BOOLEAN,
      completeAt: DataTypes.DATE,
      userId: DataTypes.INTEGER,
      courseId: DataTypes.INTEGER,
      paymentId: DataTypes.INTEGER,
    },
    {
      sequelize,
      modelName: "enrollments",
      hooks: {
        afterCreate: async (enrollment, options) => {
          try {
            await sequelize.models.courses.increment('totalStudents', {
              by: 1,
              where: { id: enrollment.courseId },
              transaction: options.transaction
            });
          } catch (err) {
            console.error("Failed to increment course totalStudents:", err.message);
          }
        },
        afterDestroy: async (enrollment, options) => {
          try {
            await sequelize.models.courses.decrement('totalStudents', {
              by: 1,
              where: { id: enrollment.courseId },
              transaction: options.transaction
            });
          } catch (err) {
            console.error("Failed to decrement course totalStudents:", err.message);
          }
        }
      }
    },
  );
  return enrollments;
};
