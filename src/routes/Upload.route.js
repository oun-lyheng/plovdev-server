const express = require('express');
const router = express.Router();
const { getPresignedUploadUrl } = require('../controller/Upload.controller');
const { authenticateToken, isInstructor } = require('../middlewares/authMiddleware');

router.post('/uploads/presigned-url', /* #swagger.tags = ['Upload'] */ authenticateToken, isInstructor, getPresignedUploadUrl);

module.exports = router;
