const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middlewares/authMiddleware');
const {
  createQuiz,
  addQuestions,
  attemptQuiz,
  getMyAttempts,
  getQuizById,
} = require('../controller/Quiz.controller');

// ─── Student Routes ───────────────────────────────────────────────────────────

// Fetch a quiz with its questions (correct_answer excluded — grading is server-side)
router.get('/quizzes/:quizId', /* #swagger.tags = ['Quizzes'] */ authenticateToken, getQuizById);

// Attempt a quiz (submit answers → backend grades and returns score + optional cert)
router.post('/quizzes/:quizId/attempt', /* #swagger.tags = ['Quizzes'] */ authenticateToken, attemptQuiz);

// Get all my previous attempts for a quiz
router.get('/quizzes/:quizId/attempts/me', /* #swagger.tags = ['Quizzes'] */ authenticateToken, getMyAttempts);

// ─── Teacher Routes ───────────────────────────────────────────────────────────

// Create a quiz for a course (pass sectionId in body for section quiz, omit for final quiz)
router.post('/courses/:courseId/quizzes', /* #swagger.tags = ['Quizzes'] */ authenticateToken, createQuiz);

// Add questions to a quiz
router.post('/quizzes/:quizId/questions', /* #swagger.tags = ['Quizzes'] */ authenticateToken, addQuestions);

module.exports = router;

