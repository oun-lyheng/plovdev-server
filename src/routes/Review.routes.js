const express = require('express');
const router = express.Router();

const {
  createReview,
  updateReview,
  deleteReview,
  getCourseReviews
} = require('../controller/Review.controller');

const { authenticateToken, isEnrolled } = require('../middlewares/authMiddleware');

// Public: Get all reviews for a specific course
router.get('/courses/:courseId/reviews', /* #swagger.tags = ['Reviews'] */ getCourseReviews);

// Student: Submit a review for a course (Requires student to be enrolled)
router.post('/courses/:courseId/reviews', /* #swagger.tags = ['Reviews'] */ authenticateToken, isEnrolled, createReview);

// Student: Update their existing review
router.put('/reviews/:reviewId', /* #swagger.tags = ['Reviews'] */ authenticateToken, updateReview);

// Student/Admin: Delete a review
router.delete('/reviews/:reviewId', /* #swagger.tags = ['Reviews'] */ authenticateToken, deleteReview);

module.exports = router;
