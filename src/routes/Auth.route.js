const express = require('express');
const router = express.Router();
const {
  register,
  login,
  logout,
  refreshTokenFunc,
  getMe,
  forgotPassword,
  verifyForgotOtp,
  resetPassword,
  changePassword,
  loginWIthGoogle,
  getOAuthToken,
  withdraw,
} = require('../controller/Auth.controller');
const { loginLimiter, authLimiter, otpVerificationLimiter } = require('../middlewares/rateLimits');
const { authenticateToken } = require('../middlewares/authMiddleware');
const passport = require('passport');

// ─── Auth Routes ───────────────────────────────────────────────────────────────
router.post('/auth/register', /* #swagger.tags = ['Auth'] */    authLimiter, register);
router.post('/auth/login',    /* #swagger.tags = ['Auth'] */    loginLimiter, login);
router.post('/auth/logout',   /* #swagger.tags = ['Auth'] */    authenticateToken, logout); // protected
router.post('/auth/refreshtoken', /* #swagger.tags = ['Auth'] */ refreshTokenFunc);

router.get('/users/me', /* #swagger.tags = ['Auth'] */          authenticateToken, getMe);
router.delete('/auth/withdraw', /* #swagger.tags = ['Auth'] */  authenticateToken, withdraw);

// ─── Password Management ───────────────────────────────────────────────────────
router.post('/auth/change-password',    /* #swagger.tags = ['Auth'] */ authenticateToken, changePassword);
router.post('/auth/forgot-password',    /* #swagger.tags = ['Auth'] */ authLimiter, forgotPassword);
router.post('/auth/verify-forgot-otp',  /* #swagger.tags = ['Auth'] */ otpVerificationLimiter, verifyForgotOtp);
router.post('/auth/reset-password',     /* #swagger.tags = ['Auth'] */ resetPassword);

// ─── Google OAuth ──────────────────────────────────────────────────────────────
router.get('/auth/google', /* #swagger.tags = ['Auth'] */
  passport.authenticate('google', {
    scope: ['profile', 'email'],
  })
);

router.get('/auth/google/callback', /* #swagger.tags = ['Auth'] */
  (req, res, next) => {
    passport.authenticate('google', { session: false }, (err, user, info) => {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      if (err) {
        if (err.message === 'email_exists_local') {
          return res.redirect(`${frontendUrl}/login?error=email_exists_local`);
        }
        return res.redirect(`${frontendUrl}/login?error=oauth_failed`);
      }
      if (!user) {
        return res.redirect(`${frontendUrl}/login?error=oauth_failed`);
      }
      req.user = user;
      next();
    })(req, res, next);
  },
  loginWIthGoogle
);

/**
 * Frontend calls this endpoint immediately after the /oauth-callback redirect
 * to exchange the short-lived httpOnly cookie for the accessToken in JSON.
 * This avoids exposing the token in the URL.
 */
router.get('/auth/oauth-token', /* #swagger.tags = ['Auth'] */ getOAuthToken);

module.exports = router;
