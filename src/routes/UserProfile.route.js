const express = require('express');
const router = express.Router();

const { createProfile, getUserProfile, getUserProfileById, updateUserProfile, deactivateInstructor } = require("../controller/UserProfile.controller");
const { authenticateToken } = require('../middlewares/authMiddleware');

const {uploadToProfile} = require("../utils/multer");

router.post('/user/me/profile', /* #swagger.tags = ['User profile'] */  authenticateToken, uploadToProfile.single('file'), createProfile);
router.put('/user/me/profile', /* #swagger.tags = ['User profile'] */  authenticateToken, uploadToProfile.single('file'), updateUserProfile);
router.get('/user/me/profile', /* #swagger.tags = ['User profile'] */  authenticateToken, getUserProfile);
router.get('/user/profile/:userId', /* #swagger.tags = ['User profile'] */  getUserProfileById); // for everyone can access user profile
router.post('/user/me/deactivate-instructor', /* #swagger.tags = ['User profile'] */  authenticateToken, deactivateInstructor);

module.exports = router;
