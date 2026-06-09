const express = require('express');
const router = express.Router();
const { getTeacherDashboard, getTeacherStudents, getTeacherQuestions, getQuestionThread, replyToQuestion, deleteQuestionThread, getTeacherPayouts, updatePayoutDetails, getTeacherProfile } = require("../controller/Instructor.controller");
const { authenticateToken, isInstructor } = require('../middlewares/authMiddleware');
const { uploadToProfile } = require("../utils/multer");

router.get('/user/teacher-dashboard', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getTeacherDashboard);
router.get('/user/teacher-students', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getTeacherStudents);
router.get('/user/teacher-questions', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getTeacherQuestions);
router.get('/user/teacher-questions/:postId', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getQuestionThread);
router.post('/user/teacher-questions/:postId/replies', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, replyToQuestion);
router.delete('/user/teacher-questions/:postId', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, deleteQuestionThread);

router.get('/user/payouts', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getTeacherPayouts);
router.put('/user/payouts/details', /* #swagger.tags = ['User profile'] */ authenticateToken, uploadToProfile.single('khqr'), updatePayoutDetails);

router.get('/user/teacher-profile', /* #swagger.tags = ['User profile'] */ authenticateToken, isInstructor, getTeacherProfile);

module.exports = router;
