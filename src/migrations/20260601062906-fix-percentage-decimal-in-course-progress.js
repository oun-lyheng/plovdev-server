'use strict';

/**
 * Migration: Fix percentage column precision in course_progresses table.
 *
 * Problem: The original migration defined `percentage` as DECIMAL(5, 4),
 * which can only store values up to 9.9999. However, the controller
 * calculates percentage on a 0–100 scale (e.g., 70.00 for 70% complete).
 * Storing 70.00 in a DECIMAL(5,4) column causes a PostgreSQL out-of-range error.
 *
 * Fix: Change `percentage` to DECIMAL(6, 2) which supports values from
 * 0.00 to 9999.99 — safely covering the 0.00–100.00 range we need.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    // Change the column type to DECIMAL(6, 2) to correctly store 0.00–100.00
    await queryInterface.changeColumn('course_progresses', 'percentage', {
      type: Sequelize.DECIMAL(6, 2),
      defaultValue: 0.00,
      allowNull: true
    });
  },

  async down(queryInterface, Sequelize) {
    // Revert back to original (note: data stored as 0–100 will be truncated)
    await queryInterface.changeColumn('course_progresses', 'percentage', {
      type: Sequelize.DECIMAL(5, 4),
      defaultValue: 0.00,
      allowNull: true
    });
  }
};
