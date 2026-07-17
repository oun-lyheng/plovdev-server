const express = require('express');
const router = express.Router();

const {
    approveJob,
    rejectJob,
    requestChangeJob,
    getDashboardStats,
    getAdminUsers,
    getAdminUserById,
    toggleBlockUser,
    deleteUser,
    adminCreateUser,
    getAdminCourses,
    getAdminCourseById,
    approveCourse,
    rejectCourse,
    requestChangeCourse,
    getPendingCourses,
    approvePayout,
    rejectPayout,
    resetPayout,
    getPendingPayouts,
    getAdminPayments,
    getAdminPayouts,
    getAdminJobs,
    getAdminJobById,
    deleteJob,
    getAdminSettings,
    updateAdminSettings,
    refundPayment,
    approveInstructor,
    getWithdrawalSurveys,
    purgeCourse
} = require('../controller/Admin.controller');

const { authenticateToken: authenticate, isAdmin } = require('../middlewares/authMiddleware');
const { uploadToProfile } = require('../utils/multer');

// Job Board Admin Actions
router.get('/jobs', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminJobs);
router.get('/jobs/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminJobById);
router.delete('/jobs/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, deleteJob);

// Teacher Payouts Listing
router.get('/payouts', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminPayouts);

// Student Payments
router.get('/payments', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminPayments);
router.patch('/payments/:id/refund', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, refundPayment);

// User Management
router.get('/users', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminUsers);
router.get('/users/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminUserById);
router.post('/users', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, adminCreateUser);
router.patch('/users/:id/block', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, toggleBlockUser);
router.patch('/users/:id/verify', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approveInstructor);
router.delete('/users/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, deleteUser);
router.get('/withdrawal-surveys', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getWithdrawalSurveys);

// Dashboard Overview Metrics
router.get('/dashboard', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getDashboardStats);

// Admin Settings
router.get('/settings', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminSettings);
router.put('/settings', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, updateAdminSettings);

// Job Approvals
router.patch('/jobs/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approveJob);
router.patch('/jobs/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectJob);
router.patch('/jobs/:id/request-change', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, requestChangeJob);

// Course Approvals & Review
router.get('/courses', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminCourses);
router.get('/courses/pending', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getPendingCourses);
router.get('/courses/:id', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getAdminCourseById);
router.patch('/courses/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, approveCourse);
router.patch('/courses/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectCourse);
router.patch('/courses/:id/request-change', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, requestChangeCourse);
router.delete('/courses/:id/purge', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, purgeCourse);

// Payout Approvals
router.get('/payouts/pending', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, getPendingPayouts);
router.patch('/payouts/:id/approve', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, uploadToProfile.single('receipt'), approvePayout);
router.patch('/payouts/:id/reject', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, rejectPayout);
router.patch('/payouts/:id/reset', /* #swagger.tags = ['Admin'] */ authenticate, isAdmin, resetPayout);

module.exports = router;
