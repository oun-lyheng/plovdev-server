const express = require('express');
const router = express.Router();
const { getTeacherDashboard, getTeacherStudents, getTeacherQuestions, getQuestionThread, replyToQuestion, getTeacherPayouts, updatePayoutDetails, getTeacherProfile, updateTeacherProfile } = require("../controller/Instructor.controller");
const { authenticateToken } = require('../middlewares/authMiddleWare');
const { uploadToProfile } = require("../utils/multer");

router.get('/user/teacher-dashboard', /* #swagger.tags = ['User profile'] */ authenticateToken, getTeacherDashboard);
router.get('/user/teacher-students', /* #swagger.tags = ['User profile'] */ authenticateToken, getTeacherStudents);
router.get('/user/teacher-questions', /* #swagger.tags = ['User profile'] */ authenticateToken, getTeacherQuestions);
router.get('/user/teacher-questions/:postId', /* #swagger.tags = ['User profile'] */ authenticateToken, getQuestionThread);
router.post('/user/teacher-questions/:postId/replies', /* #swagger.tags = ['User profile'] */ authenticateToken, replyToQuestion);

router.get('/user/payouts', /* #swagger.tags = ['User profile'] */ authenticateToken, getTeacherPayouts);
router.put('/user/payouts/details', /* #swagger.tags = ['User profile'] */ authenticateToken, uploadToProfile.single('khqr'), updatePayoutDetails);

router.get('/user/teacher-profile', /* #swagger.tags = ['User profile'] */ authenticateToken, getTeacherProfile);
router.put('/user/teacher-profile', /* #swagger.tags = ['User profile'] */ authenticateToken, uploadToProfile.single('file'), updateTeacherProfile);

module.exports = router;
