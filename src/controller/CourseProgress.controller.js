const { Op } = require('sequelize');
const { LessonProgress, course_progress, lessons, sections, enrollments, Quiz, QuizAttempt, Certificate, quiz_completion } = require('../models');
const AppError = require('../utils/appError');
const { v4: uuidv4 } = require('uuid');

// ─── Toggle Lesson Completion ───────────────────────────────────────────────
// PATCH /courses/:courseId/lessons/:lessonId/progress/toggle
const toggleLessonProgress = async (req, res) => {
  const { courseId, lessonId } = req.params;
  const userId = req.user.id;

  // 1. Guard: user must be enrolled in the course
  const enrollment = await enrollments.findOne({ where: { userId, courseId } });
  if (!enrollment) {
    throw new AppError('You are not enrolled in this course.', 403);
  }

  // 2. Guard: lesson must exist and belong to this course (via section)
  const lesson = await lessons.findOne({
    where: { id: lessonId },
    include: [{ model: sections, as: 'section', where: { courseId }, attributes: ['id'] }],
  });
  if (!lesson) {
    throw new AppError('Lesson not found in this course.', 404);
  }

  // 3. Find existing lesson progress or create a new one
  let lessonProgress = await LessonProgress.findOne({ where: { userId, lessonId } });

  if (!lessonProgress) {
    lessonProgress = await LessonProgress.create({
      userId,
      lessonId,
      is_complete: false,
      last_position_secs: 0,
      completedAt: null,
    });
  }

  // 4. Toggle the completion state
  const newState = !lessonProgress.is_complete;
  await lessonProgress.update({
    is_complete: newState,
    completedAt: newState ? new Date() : null,
  });

  // 5. Recalculate course progress ─────────────────────────────────────────
  // Count total lessons in this course (via sections)
  const courseSections = await sections.findAll({
    where: { courseId },
    attributes: ['id'],
  });
  const sectionIds = courseSections.map((s) => s.id);

  const totalLessons = await lessons.count({
    where: { sectionId: { [Op.in]: sectionIds } },
  });

  // Count lessons the user has completed in this course
  const completedLessons = await LessonProgress.count({
    distinct: true,
    col: 'lessonId',
    where: {
      userId,
      is_complete: true,
      lessonId: {
        [Op.in]: await lessons.findAll({
          where: { sectionId: { [Op.in]: sectionIds } },
          attributes: ['id'],
        }).then((rows) => rows.map((r) => r.id)),
      },
    },
  });

  const percentage = totalLessons > 0 ? (completedLessons / totalLessons) * 100 : 0;

  const isCompleted = percentage >= 100;

  // 6. Find or create course_progress record, then update
  let courseProgress = await course_progress.findOne({ where: { userId, courseId } });

  if (!courseProgress) {
    courseProgress = await course_progress.create({
      userId,
      courseId,
      total_lessons: totalLessons,
      completed_lessons: completedLessons,
      percentage,
      is_completed: isCompleted,
      last_accessed: new Date(),
      complete_at: isCompleted ? new Date() : null,
      lastLessonId: lessonId,
    });
  } else {
    await courseProgress.update({
      total_lessons: totalLessons,
      completed_lessons: completedLessons,
      percentage,
      is_completed: isCompleted,
      last_accessed: new Date(),
      complete_at: isCompleted ? new Date() : courseProgress.complete_at,
      lastLessonId: lessonId,
    });
  }

  let certificate = null;
  if (isCompleted) {
    const courseQuizzes = await Quiz.findAll({
      where: { courseId }
    });
    
    let passedAllQuizzes = true;
    if (courseQuizzes.length > 0) {
      const quizIds = courseQuizzes.map(q => q.id);
      const passedAttempts = await QuizAttempt.findAll({
        where: {
          userId,
          quizId: { [Op.in]: quizIds },
          passed: true
        }
      });
      const uniquePassedQuizIds = new Set(passedAttempts.map(a => a.quizId));
      if (uniquePassedQuizIds.size < courseQuizzes.length) {
        passedAllQuizzes = false;
      }
    }

    if (passedAllQuizzes) {
      const existingCert = await Certificate.findOne({
        where: { userId, courseId }
      });
      if (!existingCert) {
        certificate = await Certificate.create({
          verification_id: uuidv4(),
          issued_at: new Date(),
          userId,
          courseId
        });
      } else {
        certificate = existingCert;
      }
    }
  }

  // 7. Re-fetch for clean response (Create Then Fetch pattern)
  const updatedProgress = await course_progress.findOne({
    where: { userId, courseId },
  });

  res.status(200).json({
    status: 'success',
    message: `Lesson marked as ${newState ? 'completed' : 'incomplete'}.`,
    data: {
      lessonProgress: {
        lessonId: Number(lessonId),
        is_complete: newState,
        completedAt: lessonProgress.completedAt,
      },
      courseProgress: updatedProgress,
      certificateGenerated: !!certificate,
      certificate: certificate,
    },
  });

  
};

// ─── Get My Course Progress ─────────────────────────────────────────────────
// GET /courses/:courseId/progress/me
const getMyCourseProgress = async (req, res) => {
  const { courseId } = req.params;
  const userId = req.user.id;

  const progress = await course_progress.findOne({ where: { userId, courseId } });
  if (!progress) {
    throw new AppError('No progress record found for this course. Start a lesson first.', 404);
  }

  res.status(200).json({
    status: 'success',
    message: 'Course progress retrieved successfully.',
    data: progress,
  });
};

// ─── Get All Completed Lessons In Course ────────────────────────────────────
// GET /courses/:courseId/progress/lessons
const getCompletedLessons = async (req, res) => {
  const { courseId } = req.params;
  const userId = req.user.id;

  // Resolve all lesson IDs for this course
  const courseSections = await sections.findAll({
    where: { courseId },
    attributes: ['id'],
  });
  const sectionIds = courseSections.map((s) => s.id);

  const courseLessons = await lessons.findAll({
    where: { sectionId: { [Op.in]: sectionIds } },
    attributes: ['id'],
  });
  const courseLessonIds = courseLessons.map((l) => l.id);

  const completedLessons = await LessonProgress.findAll({
    where: {
      userId,
      is_complete: true,
      lessonId: { [Op.in]: courseLessonIds },
    },
    order: [['completedAt', 'DESC']],
  });

  res.status(200).json({
    status: 'success',
    message: 'Completed lessons retrieved successfully.',
    data: completedLessons,
  });
};

<<<<<<< HEAD
// ─── Toggle Quiz Section Completion ─────────────────────────────────────────
// PATCH /courses/:courseId/sections/:sectionId/quiz/complete
const toggleQuizCompletion = async (req, res) => {
  const { courseId, sectionId } = req.params;
  const userId = req.user.id;

  // Guard: user must be enrolled OR be the teacher or admin
  const enrollment = await enrollments.findOne({ where: { userId, courseId } });
  const isAdmin = req.user.role === 'admin';

  // Also allow the course teacher
  const { courses } = require('../models');
  const course = await courses.findByPk(courseId, { attributes: ['teacherId'] });
  const isTeacher = course && String(course.teacherId) === String(userId);

  if (!enrollment && !isAdmin && !isTeacher) {
    throw new AppError('You are not enrolled in this course.', 403);
  }

  // Check if section belongs to course
  const section = await sections.findOne({ where: { id: sectionId, courseId } });
  if (!section) {
    throw new AppError('Section not found in this course.', 404);
  }

  // Toggle: if exists delete it (uncomplete), if not exists create it (complete)
  const existing = await quiz_completion.findOne({ where: { userId, sectionId, courseId } });

  if (existing) {
    await existing.destroy();
    return res.status(200).json({
      status: 'success',
      message: 'Quiz marked as incomplete.',
      completed: false,
      sectionId: Number(sectionId)
    });
  }

  await quiz_completion.create({
    userId,
    sectionId,
    courseId,
    completedAt: new Date()
  });

  res.status(200).json({
    status: 'success',
    message: 'Quiz marked as complete.',
    completed: true,
    sectionId: Number(sectionId)
  });
};

// ─── Get Completed Quiz Sections ─────────────────────────────────────────────
=======
// ─── Get All Completed Quizzes In Course ────────────────────────────────────
>>>>>>> 41a82bc (fiz quiz)
// GET /courses/:courseId/progress/quizzes
const getCompletedQuizzes = async (req, res) => {
  const { courseId } = req.params;
  const userId = req.user.id;

<<<<<<< HEAD
  const completions = await quiz_completion.findAll({
    where: { userId, courseId },
    attributes: ['sectionId', 'completedAt']
  });

  res.status(200).json({
    status: 'success',
    message: 'Completed quizzes retrieved successfully.',
    data: completions
=======
  const courseQuizzes = await Quiz.findAll({
    where: { courseId },
    attributes: ['id', 'sectionId']
  });

  if (courseQuizzes.length === 0) {
    return res.status(200).json({
      status: 'success',
      message: 'Completed quizzes retrieved successfully.',
      data: []
    });
  }

  const quizIds = courseQuizzes.map(q => q.id);

  const passedAttempts = await QuizAttempt.findAll({
    where: {
      userId,
      quizId: { [Op.in]: quizIds },
      passed: true
    },
    attributes: ['quizId']
  });

  const passedQuizIds = new Set(passedAttempts.map(a => a.quizId));
  const completedQuizzes = courseQuizzes.filter(q => passedQuizIds.has(q.id));

  res.status(200).json({
    status: 'success',
    message: 'Completed quizzes retrieved successfully.',
    data: completedQuizzes
>>>>>>> 41a82bc (fiz quiz)
  });
};

module.exports = {
  toggleLessonProgress,
  getMyCourseProgress,
  getCompletedLessons,
<<<<<<< HEAD
  toggleQuizCompletion,
=======
>>>>>>> 41a82bc (fiz quiz)
  getCompletedQuizzes,
};
