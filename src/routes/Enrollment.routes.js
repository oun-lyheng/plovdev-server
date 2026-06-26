const express = require('express');
const router = express.Router();
const { getMyEnrolledCourses, getAllEnrollments, enrollInCourse } = require('../controller/Enrollment.controller');
const { authenticateToken, isAdmin } = require('../middlewares/authMiddleware');

// STUDENT ROUTE
router.get('/my-courses', authenticateToken, /* #swagger.tags = ['Enrollment'] */ getMyEnrolledCourses);
router.post('/enroll', authenticateToken, /* #swagger.tags = ['Enrollment'] */ enrollInCourse);

// ADMIN ROUTES
router.get('/admin', authenticateToken, isAdmin, /* #swagger.tags = ['Enrollment'] */ getAllEnrollments);

module.exports = router;
