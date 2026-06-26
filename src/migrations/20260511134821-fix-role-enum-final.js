'use strict';

module.exports = {
  up: async (queryInterface) => {
    // 1. Ensure 'user' is added as a temporary value if it doesn't exist
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'user';
    `).catch(() => {});

    // 2. Map old student/teacher values to user
    await queryInterface.sequelize.query(`
      UPDATE "Users" SET "role" = 'user' WHERE "role"::text IN ('student', 'teacher');
    `);

    // 3. Rename old type
    await queryInterface.sequelize.query(`
      ALTER TYPE "enum_Users_role" RENAME TO "enum_Users_role_old";
    `);

    // 4. Create new enum type
    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_Users_role" AS ENUM('admin', 'user');
    `);

    // 5. Alter column type using safe casting
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" TYPE "enum_Users_role" USING "role"::text::"enum_Users_role";
    `);

    // 6. Restore default value
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" SET DEFAULT 'user';
    `);

    // 7. Drop the old renamed type
    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_Users_role_old";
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