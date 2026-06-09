const express = require("express");
const router = express.Router();
const { getUploadSignature } = require("../controller/Cloudinary.controller");
const { authenticateToken } = require("../middlewares/authMiddleware");

// Secured route: Only logged in users (teachers/admins/students) can get a signature
router.get("/cloudinary/signature", authenticateToken, getUploadSignature);

module.exports = router;
