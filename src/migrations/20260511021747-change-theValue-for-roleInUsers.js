'use strict';

module.exports = {
  async up (queryInterface, Sequelize) {
  // 0. Add 'user' value to the enum type first so it exists when setting default
  await queryInterface.sequelize.query(`
    ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'user';
  `);

  // 1. Force the change using raw SQL with an explicit USING clause
  // This tells Postgres exactly how to convert the old text to the new ENUM
  await queryInterface.sequelize.query(`
    ALTER TABLE "Users" 
    ALTER COLUMN "role" TYPE "enum_Users_role" 
    USING ("role"::"enum_Users_role");
  `);

  // 2. Now that the type is fixed, set the default value
  await queryInterface.sequelize.query(`
    ALTER TABLE "Users" 
    ALTER COLUMN "role" SET DEFAULT 'user';
  `);
  },

  async down (queryInterface, Sequelize) {
    // 1. Drop the default value first to avoid casting issues
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" DROP DEFAULT;
    `);

    // 2. Change column to VARCHAR temporarily so we can drop the enum type
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" TYPE VARCHAR(255);
    `);

    // 3. Drop the enum type
    await queryInterface.sequelize.query(`
      DROP TYPE IF EXISTS "enum_Users_role";
    `);

    // 4. Create the old enum type
    await queryInterface.sequelize.query(`
      CREATE TYPE "enum_Users_role" AS ENUM('admin', 'teacher');
    `);

    // 5. Change column back to enum_Users_role, converting any 'user' value to 'teacher'
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" 
      ALTER COLUMN "role" TYPE "enum_Users_role" 
      USING (CASE WHEN "role" = 'user' THEN 'teacher'::"enum_Users_role" ELSE "role"::"enum_Users_role" END);
    `);

    // 6. Set default value to 'teacher'
    await queryInterface.sequelize.query(`
      ALTER TABLE "Users" ALTER COLUMN "role" SET DEFAULT 'teacher'::"enum_Users_role";
    `);
  }
};
