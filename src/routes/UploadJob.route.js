const express = require("express");
const router = express.Router();

const { getJobStatus } = require("../controller/UploadJob.controller");
const { authenticateToken } = require("../middlewares/authMiddleware");

// GET /api/v1/upload-jobs/:jobId — poll job status (fallback when Socket.IO is unavailable)
router.get("/upload-jobs/:jobId", authenticateToken, getJobStatus);

module.exports = router;
