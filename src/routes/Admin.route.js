const express = require('express');
const router = express.Router();

const {
    approveJob,
    rejectJob,
    getAdminCourses,
    getAdminCourseById,
    approveCourse,
    rejectCourse,
    getPendingCourses,
    approvePayout,
    rejectPayout,
    getPendingPayouts
} = require('../controller/Admin.controller');

const { authenticateToken: authenticate, isAdmin } = require('../middlewares/authMiddleWare');

// Job Approvals
router.patch('/jobs/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approveJob);
router.patch('/jobs/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectJob);

// Course Approvals & Review
router.get('/courses', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminCourses);
router.get('/courses/pending', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getPendingCourses);
router.get('/courses/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminCourseById);
router.patch('/courses/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approveCourse);
router.patch('/courses/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectCourse);

// Payout Approvals
router.get('/payouts/pending', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getPendingPayouts);
router.patch('/payouts/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approvePayout);
router.patch('/payouts/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectPayout);

module.exports = router;