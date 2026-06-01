const express = require('express');
const router = express.Router();
const { getMyCertificates, verifyCertificate } = require('../controller/Certificate.controller');
const { authenticateToken } = require('../middlewares/authMiddleware');

// ─────────────────────────────────────────────────────────────────────────────
//  CERTIFICATE ROUTES
// ─────────────────────────────────────────────────────────────────────────────

// Get all certificates earned by the currently logged-in student (private)
router.get('/certificates/me', /* #swagger.tags = ['Certificates'] */ authenticateToken, getMyCertificates);

// Publicly verify a certificate by its unique verification UUID (no auth needed)
// Matches the AGENTS.md spec: GET /api/v1/certificates/:verificationId
router.get('/certificates/:verificationId', /* #swagger.tags = ['Certificates'] */ verifyCertificate);

module.exports = router;
