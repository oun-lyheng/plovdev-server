"use strict";
const { Model } = require("sequelize");

module.exports = (sequelize, DataTypes) => {
  class Users extends Model {
    static associate(models) {
      // One-to-One: A User can have one Teacher Profile
      this.hasOne(models.user_profiles, {
        foreignKey: "userId",
        as: "userProfile",
      });

      this.hasMany(models.OtpCode, {
        foreignKey: "userId",
        as: "otpcode",
      });

      this.hasMany(models.refreshTokens, {
        foreignKey: "userId",
        as: "refreshTokens",
      });

      this.hasMany(models.courses, {
        foreignKey: "teacherId",
        as: "courses",
      }); 

      this.hasMany(models.enrollments , {
        foreignKey : "userId" , as : "enrollments"
      })
      this.hasMany(models.course_progress , {
        foreignKey : "userId" , as : "course_progress"
      });
      this.hasMany(models.TeacherPayout, {
        foreignKey: "teacherId",
        as: "payouts",
      });
      this.hasMany(models.payments, {
        foreignKey: "userId",
        as: "payments",
      });
      this.hasMany(models.Review, {
        foreignKey: "userId",
        as: "reviews",
      });
      this.hasMany(models.FavoriteJob, {
        foreignKey: "userId",
        as: "favoriteJobs",
      });
      this.hasMany(models.Wishlist, {
        foreignKey: "userId",
        as: "wishlist",
      });
      this.hasMany(models.JobListing, {
        foreignKey: "userId",
        as: "jobListings",
      });
      this.hasMany(models.JobApplication, {
        foreignKey: "userId",
        as: "jobApplications",
      });
    }
  }

  Users.init(
    {
      fullName: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      userName: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
      },
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
          isEmail: true,
        },
      },
      phoneNumber: DataTypes.STRING,
      password: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      gender: {
        type: DataTypes.ENUM("male", "female", "other"),
        allowNull: true,
      },
      google_id : {
       type : DataTypes.STRING , unique : true
      },
      auth_provider : {
        type : DataTypes.ENUM("local" , "google") ,
        allowNull : false , defaultValue : "local"
      } ,
      is_verified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
      },
      is_blocked: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
      },
      role: {
        type: DataTypes.ENUM("admin" , "user"),
        defaultValue: "user",
      },
      password_changed_at: {
        type: DataTypes.DATE,
        allowNull: true,
        defaultValue: null,
      },
    },
    {
      sequelize,
      modelName: "Users",
      tableName: "Users",
    },
  );

  return Users;
};
