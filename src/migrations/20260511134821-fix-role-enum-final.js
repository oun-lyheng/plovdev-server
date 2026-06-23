'use strict';

module.exports = {
  up: async (queryInterface) => {
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'user';
    `);

    await queryInterface.sequelize.query(`
      UPDATE "Users" SET "role" = 'user' WHERE "role"::text IN ('student', 'teacher');
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" DROP COLUMN "role";
    `);

    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_Users_role";
    `);

    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_Users_role" AS ENUM('admin', 'user');
    `);

    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ADD COLUMN "role" "enum_Users_role" NOT NULL DEFAULT 'user';
    `);
  },

  down: async (queryInterface) => {
    // Remove default constraint
    await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN "role" DROP DEFAULT;`);
    // Alter column type to text
    await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN "role" TYPE text;`);
    // Drop the enum type
    await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "enum_Users_role";`);
    // Create the old enum type
    await queryInterface.sequelize.query(`CREATE TYPE "enum_Users_role" AS ENUM('student', 'teacher', 'admin');`);
    // Map values back: 'user' is mapped back to 'student'
    await queryInterface.sequelize.query(`UPDATE "Users" SET "role" = 'student' WHERE "role" = 'user';`);
    // Alter column back to enum type
    await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN "role" TYPE "enum_Users_role" USING "role"::"enum_Users_role";`);
    // Restore default constraint
    await queryInterface.sequelize.query(`ALTER TABLE "Users" ALTER COLUMN "role" SET DEFAULT 'student';`);
  }
};