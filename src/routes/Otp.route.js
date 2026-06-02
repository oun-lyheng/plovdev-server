const express = require('express');
const router = express.Router();
const { verifyOtp  , resendOtp} = require('../controller/Otp.controller');
const { authLimiter, otpVerificationLimiter } = require('../middlewares/rateLimits');

router.post('/auth/verify-otp', /* #swagger.tags = ['Otp'] */ otpVerificationLimiter, verifyOtp);
router.post('/auth/resend-otp', /* #swagger.tags = ['Otp'] */ authLimiter, resendOtp);

module.exports = router;
