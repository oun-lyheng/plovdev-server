const express = require('express');
const router = express.Router();

const {
  createCourse,
  updateCourse,
  deleteCourse,
  submitCourse,     
  archiveCourse,    
  viewCourse,
  viewCourseById,
  getTeacherCourses,
  getTeacherCoursesById,
  viewCourseContent,
  viewLandingPage,
  getLessonQaPosts,
  createQaPost,
  createQaReply,
  deleteQaReply,
  updateQaReply,
  updateQaPost,
  deleteQuestionThread,
  createCourseAsync,
} = require("../controller/Course.controller");

const { authenticateToken, isAdmin, isEnrolled, isInstructor } = require('../middlewares/authMiddleware');
const { uploadToThumbnail, uploadCourseBundle } = require("../utils/multer");

// PUBLIC
router.get('/courses', /* #swagger.tags = ['Course'] */  viewCourse)
router.get('/courses/landing', /* #swagger.tags = ['Course'] */ viewLandingPage)
router.get('/courses/me',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, getTeacherCourses)  
router.get('/courses/me/:courseId',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, getTeacherCoursesById)  
router.get('/courses/:courseId',  /* #swagger.tags = ['Course'] */  viewCourseById)

// STUDENT
router.get('/courses/:courseId/content',  /* #swagger.tags = ['Course'] */  authenticateToken, isEnrolled, viewCourseContent)  

// STUDENT Q&A
router.get('/lessons/:lessonId/qa', /* #swagger.tags = ['Q&A'] */ authenticateToken, getLessonQaPosts);
router.post('/lessons/:lessonId/qa', /* #swagger.tags = ['Q&A'] */ authenticateToken, createQaPost);
router.post('/qa/:postId/replies', /* #swagger.tags = ['Q&A'] */ authenticateToken, createQaReply);
router.delete('/qa/:postId/replies/:replyId', /* #swagger.tags = ['Q&A'] */ authenticateToken, deleteQaReply);
router.delete('/qa/replies/:replyId', /* #swagger.tags = ['Q&A'] */ authenticateToken, deleteQaReply);
router.put('/qa/:postId/replies/:replyId', /* #swagger.tags = ['Q&A'] */ authenticateToken, updateQaReply);
router.put('/qa/replies/:replyId', /* #swagger.tags = ['Q&A'] */ authenticateToken, updateQaReply);
router.put('/qa/:postId', /* #swagger.tags = ['Q&A'] */ authenticateToken, updateQaPost);
router.delete('/qa/:postId', /* #swagger.tags = ['Q&A'] */ authenticateToken, deleteQuestionThread);

// TEACHER
// Async bundle endpoint MUST be registered before /:courseId to prevent route matching issues
router.post('/courses/async-create', /* #swagger.tags = ['Course'] */ authenticateToken, isInstructor, uploadCourseBundle, createCourseAsync)
router.post('/courses', /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, uploadToThumbnail.single('thumbnail'), createCourse)
router.put('/courses/:courseId',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, uploadToThumbnail.single('thumbnail'), updateCourse)
router.delete('/courses/:courseId',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, deleteCourse)
router.post('/courses/:courseId/submit',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, submitCourse)  
router.post('/courses/:courseId/archive',  /* #swagger.tags = ['Course'] */  authenticateToken, isInstructor, archiveCourse)  

module.exports = router;
