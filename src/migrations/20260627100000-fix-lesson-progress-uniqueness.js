'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Delete duplicate LessonProgresses keeping only the first one
    await queryInterface.sequelize.query(`
      DELETE FROM "LessonProgresses"
      WHERE id NOT IN (
        SELECT MIN(id)
        FROM "LessonProgresses"
        GROUP BY "userId", "lessonId"
      );
    `);

    // 2. Add a unique constraint/index on (userId, lessonId) to prevent future duplicates
    await queryInterface.addIndex('LessonProgresses', ['userId', 'lessonId'], {
      unique: true,
      name: 'lesson_progresses_user_id_lesson_id_unique',
    });

    // 3. Recalculate and update the percentage, total_lessons, and completed_lessons in course_progresses table
    await queryInterface.sequelize.query(`
      WITH correct_progress AS (
        SELECT 
          cp.id AS progress_id,
          COALESCE(tl.total, 0) AS total_lessons,
          COALESCE(cl.completed, 0) AS completed_lessons,
          CASE 
            WHEN COALESCE(tl.total, 0) > 0 THEN ROUND((COALESCE(cl.completed, 0)::numeric / tl.total::numeric) * 100, 2)
            ELSE 0
          END AS percentage
        FROM course_progresses cp
        LEFT JOIN (
          SELECT s."courseId", COUNT(l.id) AS total
          FROM sections s
          JOIN lessons l ON l."sectionId" = s.id
          GROUP BY s."courseId"
        ) tl ON cp."courseId" = tl."courseId"
        LEFT JOIN (
          SELECT lp."userId", s."courseId", COUNT(DISTINCT lp."lessonId") AS completed
          FROM "LessonProgresses" lp
          JOIN lessons l ON lp."lessonId" = l.id
          JOIN sections s ON l."sectionId" = s.id
          WHERE lp.is_complete = true
          GROUP BY lp."userId", s."courseId"
        ) cl ON cp."userId" = cl."userId" AND cp."courseId" = cl."courseId"
      )
      UPDATE course_progresses
      SET 
        total_lessons = correct_progress.total_lessons,
        completed_lessons = correct_progress.completed_lessons,
        percentage = correct_progress.percentage,
        is_completed = CASE WHEN correct_progress.percentage >= 100 THEN true ELSE false END,
        complete_at = CASE 
          WHEN correct_progress.percentage >= 100 THEN COALESCE(course_progresses.complete_at, NOW()) 
          ELSE NULL 
        END
      FROM correct_progress
      WHERE course_progresses.id = correct_progress.progress_id;
    `);
  },

  async down(queryInterface, Sequelize) {
    // Remove the added unique index on rollback
    await queryInterface.removeIndex('LessonProgresses', 'lesson_progresses_user_id_lesson_id_unique');
  }
};
