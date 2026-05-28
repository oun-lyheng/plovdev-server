'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('Users', 'userName', {
      type: Sequelize.STRING,
      allowNull: false,
      unique: true
    })

    await queryInterface.changeColumn('Users', 'email', {
      type: Sequelize.STRING,
      allowNull: false,
      unique: true
    })

    await queryInterface.changeColumn('Users', 'role', {
      type: Sequelize.ENUM('student', 'teacher', 'admin'),
      allowNull: false,
      defaultValue: 'student'
    })

    await queryInterface.addColumn('Users', 'language_pref', {
      type: Sequelize.STRING,
      allowNull: true,
      defaultValue: 'km'
    })
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('Users', 'userName', {
      type: Sequelize.STRING,
      allowNull: true
    })

    await queryInterface.changeColumn('Users', 'email', {
      type: Sequelize.STRING,
      allowNull: true
    })

    // Raw SQL to safely change the ENUM type back to ('student', 'teacher', 'admin')
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" DROP DEFAULT;
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" TYPE VARCHAR(255);
    `);

    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_Users_role";
    `);

    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_Users_role" AS ENUM('student', 'teacher', 'admin');
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" 
      ALTER COLUMN "role" TYPE "enum_Users_role" 
      USING ("role"::"enum_Users_role");
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" SET DEFAULT 'student'::"enum_Users_role";
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" DROP NOT NULL;
    `);

    await queryInterface.removeColumn('Users', 'language_pref')
  }
}