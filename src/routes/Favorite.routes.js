const express = require('express');
const router = express.Router();

const {
  toggleFavoriteCourse,
  getFavoriteCourses,
  toggleFavoriteJob,
  getFavoriteJobs
} = require('../controller/Favorite.controller');

const { authenticateToken } = require('../middlewares/authMiddleware');

// ─────────────────────────────────────────────────────────────────────────────
//  FAVORITE COURSES (Wishlist)
//  Users can save/unsave courses from their personal wishlist.
// ─────────────────────────────────────────────────────────────────────────────

// Toggle a course in/out of the user's wishlist (PATCH = partial state change)
router.patch('/favorites/courses/:courseId', /* #swagger.tags = ['Favorites'] */ authenticateToken, toggleFavoriteCourse);

// Get all wishlisted courses for the currently logged-in user
router.get('/favorites/courses', /* #swagger.tags = ['Favorites'] */ authenticateToken, getFavoriteCourses);

// ─────────────────────────────────────────────────────────────────────────────
//  FAVORITE JOBS
//  Users can bookmark published job listings from the Job Board.
// ─────────────────────────────────────────────────────────────────────────────

// Toggle a job listing in/out of the user's favorites (PATCH = partial state change)
router.patch('/favorites/jobs/:jobId', /* #swagger.tags = ['Favorites'] */ authenticateToken, toggleFavoriteJob);

// Get all favorited job listings for the currently logged-in user
router.get('/favorites/jobs', /* #swagger.tags = ['Favorites'] */ authenticateToken, getFavoriteJobs);

module.exports = router;
