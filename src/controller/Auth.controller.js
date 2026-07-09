const db = require("../models");
const { Users, OtpCode, refreshTokens, user_profiles } = db;

const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const validator = require("validator");
const crypto = require("crypto");
const Redis = require("ioredis");

let redisClient = null;
if (process.env.REDIS_URL) {
  try {
    redisClient = new Redis(process.env.REDIS_URL);
    redisClient.on("error", (err) => {
      console.error("[Auth Controller Redis Error]:", err.message);
    });
  } catch (err) {
    console.error("[Auth Controller] Redis connection failed:", err.message);
  }
}

const { generateUsername, generateOtp } = require("../utils/generateForUser");
const sendEmail = require("../utils/sendEmail");
const { getVerificationEmail, getResetPasswordEmail } = require("../utils/emailTemplates");
const { Op } = require("sequelize");

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getCookieOptions = (maxAge, sameSite = "lax") => {
  const isProd = process.env.NODE_ENV === "production" || 
                 (process.env.FRONTEND_URL && process.env.FRONTEND_URL.includes("plovdev.site"));

  const options = {
    httpOnly: true,
    secure: isProd || sameSite === "none",
    sameSite: sameSite,
  };

  if (maxAge !== undefined) {
    options.maxAge = maxAge;
  }

  if (isProd) {
    options.domain = ".plovdev.site";
  }

  return options;
};

/**
 * Hash a refresh token before storing in DB so that even if the
 * database is compromised, raw tokens cannot be replayed.
 */
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const { REFRESH_TOKEN_MS } = require("../config/tokenConfig");

/**
 * Issue a pair of signed tokens (access + refresh).
 * Refresh token is stored HASHED in the database.
 */
const issueTokenPair = async (user) => {
  const accessToken = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );

  const rawRefreshToken = jwt.sign(
    { id: user.id, role: user.role, salt: crypto.randomBytes(16).toString("hex") },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN }
  );

  const hashedRefreshToken = hashToken(rawRefreshToken);

  await refreshTokens.create({
    token: hashedRefreshToken,
    expireAt: new Date(Date.now() + REFRESH_TOKEN_MS),
    userId: user.id,
  });

  return { accessToken, rawRefreshToken };
};

// ─── REGISTER ─────────────────────────────────────────────────────────────────
const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({ message: "Please provide all required fields" });
    }

    // Max-length guards
    if (fullName.length > 100 || email.length > 254) {
      return res.status(400).json({ message: "Input exceeds maximum allowed length" });
    }

    if (!validator.isEmail(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    if (
      !validator.isStrongPassword(password, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res.status(400).json({ message: "Weak password: at least 8 characters required" });
    }

    const existingUser = await Users.findOne({ where: { email } });
    if (existingUser) {
      if (!existingUser.is_verified) {
        const otpCode = generateOtp();

        // Send email FIRST — if it fails we don't pollute the DB
        await sendEmail(
          email,
          "PlovDev - Verify Your Email",
          getVerificationEmail(fullName, otpCode)
        );

        const hashPassword = await bcrypt.hash(password, 12);
        const userName = await generateUsername(fullName);

        await existingUser.update({
          fullName,
          userName,
          password: hashPassword,
          auth_provider: "local",
        });

        // Clean up old OTP codes for this user
        await OtpCode.destroy({ where: { userId: existingUser.id } });

        await OtpCode.create({
          code: otpCode,
          userId: existingUser.id,
          expireAt: new Date(Date.now() + 10 * 60 * 1000),
          is_used: false,
        });

        return res.json({
          message: "Registration code resent. Please check your email for OTP verification.",
          userId: existingUser.id,
        });
      }
      return res.status(400).json({ message: "Email already in use" });
    }

    const otpCode = generateOtp();

    // Send email FIRST — if it fails we don't pollute the DB
    await sendEmail(
      email,
      "PlovDev - Verify Your Email",
      getVerificationEmail(fullName, otpCode)
    );

    const hashPassword = await bcrypt.hash(password, 12); // cost 12 for production
    const userName = await generateUsername(fullName);

    const user = await Users.create({
      fullName,
      userName,
      email,
      password: hashPassword,
      role: "user",
      auth_provider: "local",
    });

    await OtpCode.create({
      code: otpCode,
      userId: user.id,
      expireAt: new Date(Date.now() + 10 * 60 * 1000),
      is_used: false,
    });

    res.json({
      message: "Registration successful. Please check your email for OTP verification.",
      userId: user.id,
    });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── LOGIN ────────────────────────────────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await Users.findOne({ where: { email } });

    // Generic message to prevent user enumeration
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.auth_provider === "google") {
      return res.status(400).json({ message: "This account uses Google login. Please sign in with Google." });
    }

    // Check account status AT LOGIN (not just at middleware)
    if (!user.is_active || user.is_blocked) {
      return res.status(403).json({ message: "Your account has been suspended. Please contact support." });
    }

    if (!user.is_verified) {
      return res.status(403).json({ message: "Please verify your email before logging in" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Clean up old expired / revoked tokens
    await refreshTokens.destroy({
      where: {
        userId: user.id,
        [Op.or]: [{ expireAt: { [Op.lt]: new Date() } }, { is_revoked: true }],
      },
    });

    // Clear old host-only cookie (without domain) to prevent duplicate cookie issues
    const isProd = process.env.NODE_ENV === "production" || 
                   (process.env.FRONTEND_URL && process.env.FRONTEND_URL.includes("plovdev.site"));
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax"
    });

    const { accessToken, rawRefreshToken } = await issueTokenPair(user);

    res.cookie("refreshToken", rawRefreshToken, getCookieOptions(REFRESH_TOKEN_MS));

    res.json({ message: "Login successful", accessToken });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── LOGOUT ───────────────────────────────────────────────────────────────────
const logout = async (req, res) => {
  try {
    const rawRefreshToken = req.cookies.refreshToken;

    if (!rawRefreshToken) {
      return res.status(400).json({ message: "Refresh token is required!" });
    }

    const hashedToken = hashToken(rawRefreshToken);

    const deleted = await refreshTokens.destroy({ where: { token: hashedToken } });

    if (!deleted) {
      return res.status(404).json({ message: "Token not found or already revoked!" });
    }

    // Extract access token to blacklist it
    let token = null;
    const authHeader = req.headers["authorization"];
    if (authHeader) {
      token = authHeader.split(" ")[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (token) {
      try {
        const decoded = jwt.decode(token);
        if (decoded && decoded.exp) {
          const remainingSeconds = decoded.exp - Math.floor(Date.now() / 1000);
          if (remainingSeconds > 0 && redisClient) {
            await redisClient.set(`blacklist:${token}`, "1", "EX", remainingSeconds);
          }
        }
      } catch (err) {
        console.error("[Logout] Failed to blacklist token:", err.message);
      }
    }

    res.clearCookie("refreshToken", getCookieOptions());

    res.clearCookie("accessToken", getCookieOptions());

    // Explicitly clear old host-only cookies (without domain) to ensure clean migration
    const isProd = process.env.NODE_ENV === "production" || 
                   (process.env.FRONTEND_URL && process.env.FRONTEND_URL.includes("plovdev.site"));
    const hostOnlyOptions = { httpOnly: true, secure: isProd, sameSite: "lax" };
    res.clearCookie("refreshToken", hostOnlyOptions);
    res.clearCookie("accessToken", hostOnlyOptions);

    res.json({ message: "Logout successful" });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── CHANGE PASSWORD ──────────────────────────────────────────────────────────
const changePassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { oldPassword, newPassword } = req.body;

    const user = await Users.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    // Google users cannot change password
    if (user.auth_provider === "google") {
      return res.status(400).json({
        message: "This account uses Google authentication. Password changes are managed through Google.",
      });
    }

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: "Old and new passwords are required" });
    }

    const isMatch = await bcrypt.compare(oldPassword.trim(), user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Incorrect current password!" });
    }

    if (oldPassword.trim() === newPassword.trim()) {
      return res.status(400).json({ message: "New password must be different from current password" });
    }

    if (
      !validator.isStrongPassword(newPassword, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res.status(400).json({ message: "Weak password: at least 8 characters required" });
    }

    const hashPassword = await bcrypt.hash(newPassword.trim(), 12);
    // Stamp password_changed_at so authMiddleware can invalidate existing access tokens
    await user.update({ password: hashPassword, password_changed_at: new Date() });

    // Revoke all refresh tokens to force re-login everywhere
    await refreshTokens.update({ is_revoked: true }, { where: { userId } });

    res.json({ message: "Password changed successfully!" });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── FORGOT PASSWORD ──────────────────────────────────────────────────────────
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required!" });
    }

    if (!validator.isEmail(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    const user = await Users.findOne({ where: { email } });

    // Generic response to prevent user enumeration
    if (!user) {
      return res.json({ message: "If that email is registered, you will receive a password reset code shortly." });
    }

    // Google users cannot reset password
    if (user.auth_provider === "google") {
      return res.json({ message: "If that email is registered, you will receive a password reset code shortly." });
    }

    const otpCode = generateOtp();

    // Send email first
    await sendEmail(
      email,
      "PlovDev - Reset Your Password",
      getResetPasswordEmail(user.fullName, otpCode)
    );

    // Replace old OTPs
    await OtpCode.destroy({ where: { userId: user.id } });

    await OtpCode.create({
      code: otpCode,
      userId: user.id,
      expireAt: new Date(Date.now() + 10 * 60 * 1000),
      is_used: false,
    });

    res.json({
      message: "If that email is registered, you will receive a password reset code shortly.",
    });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── VERIFY FORGOT OTP ────────────────────────────────────────────────────────
const verifyForgotOtp = async (req, res) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      return res.status(400).json({ message: "Please provide email and code!" });
    }

    const user = await Users.findOne({ where: { email } });
    if (!user) {
      return res.status(400).json({ message: "Invalid OTP code!" });
    }

    const otp = await OtpCode.findOne({ where: { userId: user.id, code, is_used: false } });

    if (!otp) {
      return res.status(400).json({ message: "Invalid OTP code!" });
    }

    if (new Date() > otp.expireAt) {
      return res.status(400).json({ message: "OTP code has expired!" });
    }

    await otp.update({ is_used: true });

    // Use a SEPARATE secret for reset tokens plus the user's password hash (S-01 fix)
    const resetToken = jwt.sign(
      { userId: user.id },
      process.env.JWT_RESET_SECRET + user.password,
      { expiresIn: "15m" }
    );

    res.cookie("resetToken", resetToken, getCookieOptions(15 * 60 * 1000));

    res.json({ message: "OTP verified successfully. You can now reset your password." });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── RESET PASSWORD ───────────────────────────────────────────────────────────
const resetPassword = async (req, res) => {
  try {
    const { newPassword } = req.body;
    const rawResetToken = req.cookies.resetToken;

    if (!newPassword) {
      return res.status(400).json({ message: "Please provide a new password!" });
    }

    if (!rawResetToken) {
      return res.status(401).json({ message: "Reset token is missing or expired!" });
    }

    if (
      !validator.isStrongPassword(newPassword, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res.status(400).json({ message: "Weak password: at least 8 characters required" });
    }

    let userId;
    let user;
    try {
      const decodedPayload = jwt.decode(rawResetToken);
      if (!decodedPayload || !decodedPayload.userId) {
        return res.status(401).json({ message: "Invalid or expired reset token!" });
      }
      userId = decodedPayload.userId;

      user = await Users.findOne({ where: { id: userId }, attributes: ["id", "role", "password"] });
      if (!user) {
        return res.status(404).json({ message: "User not found!" });
      }

      // Verify with dynamic secret (incorporating the current user password hash)
      jwt.verify(rawResetToken, process.env.JWT_RESET_SECRET + user.password);
    } catch {
      return res.status(401).json({ message: "Invalid or expired reset token!" });
    }

    const isSamePassword = await bcrypt.compare(newPassword.trim(), user.password);
    if (isSamePassword) {
      return res.status(400).json({ message: "New password must be different from current password" });
    }

    const hashPassword = await bcrypt.hash(newPassword, 12);
    // Stamp password_changed_at so authMiddleware can invalidate existing access tokens
    await Users.update({ password: hashPassword, password_changed_at: new Date() }, { where: { id: userId } });

    // Destroy all refresh tokens to force re-login
    await refreshTokens.destroy({ where: { userId } });

    const isProd = process.env.NODE_ENV === "production" || 
                   (process.env.FRONTEND_URL && process.env.FRONTEND_URL.includes("plovdev.site"));
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax"
    });

    const { accessToken, rawRefreshToken } = await issueTokenPair(user);

    res.cookie("refreshToken", rawRefreshToken, getCookieOptions(REFRESH_TOKEN_MS));

    res.clearCookie("resetToken", getCookieOptions());

    // Explicitly clear old host-only reset token if it exists
    res.clearCookie("resetToken", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax"
    });

    res.json({ message: "Password reset successfully. Please login again.", accessToken });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── REFRESH TOKEN ────────────────────────────────────────────────────────────
// Grace period for rotation race conditions (rapid F5 / page refresh):
// When the browser fires two near-simultaneous refresh requests (common when the
// user presses F5 before the first response arrives), the server rotates the token
// on request #1 but request #2 still carries the old cookie. Instead of returning
// 401 (which logs the user out), we check if the token was rotated within the last
// ROTATION_GRACE_MS milliseconds and, if so, issue a fresh pair.
const ROTATION_GRACE_MS = 30 * 1000; // 30 seconds

const refreshTokenFunc = async (req, res) => {
  try {
    const rawRefreshToken = req.cookies.refreshToken;

    if (!rawRefreshToken) {
      return res.status(401).json({ message: "Refresh token is required!" });
    }

    const hashedToken = hashToken(rawRefreshToken);

    // ── 1. Happy path: find an active, non-revoked, non-expired token ──────────
    let tokenRecord = await refreshTokens.findOne({
      where: {
        token: hashedToken,
        is_revoked: false,
        expireAt: { [Op.gt]: new Date() },
      },
    });

    // ── 2. Grace period: token not found as active — was it just rotated? ──────
    //    Handles rapid F5 where the browser sends the old cookie before receiving
    //    the new Set-Cookie header from the first rotation response.
    if (!tokenRecord) {
      const recentlyRotated = await refreshTokens.findOne({
        where: {
          token: hashedToken,
          is_revoked: true,
          updatedAt: { [Op.gt]: new Date(Date.now() - ROTATION_GRACE_MS) },
        },
      });

      if (!recentlyRotated) {
        // Token is genuinely expired / revoked for security reasons — reject.
        return res.status(401).json({ message: "Token not found or already revoked!" });
      }

      // Token was rotated within grace period — verify JWT is still cryptographically valid
      let decodedGrace;
      try {
        decodedGrace = jwt.verify(rawRefreshToken, process.env.JWT_REFRESH_SECRET);
      } catch {
        return res.status(401).json({ message: "Invalid refresh token!" });
      }

      const graceUser = await Users.findByPk(decodedGrace.id, { attributes: ["id", "role", "is_active", "is_blocked"] });
      if (!graceUser || !graceUser.is_active || graceUser.is_blocked) {
        return res.status(403).json({ message: "Your account has been suspended!" });
      }

      // Issue a fresh rotation for the racing request
      const { accessToken: graceAccessToken, rawRefreshToken: graceRawRefresh } = await issueTokenPair(graceUser);
      res.cookie("refreshToken", graceRawRefresh, getCookieOptions(REFRESH_TOKEN_MS));
      return res.json({ accessToken: graceAccessToken });
    }

    // ── 3. Normal rotation flow ───────────────────────────────────────────────
    let decoded;
    try {
      decoded = jwt.verify(rawRefreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res.status(401).json({ message: "Invalid refresh token!" });
    }

    // Check account status on every refresh
    const user = await Users.findByPk(decoded.id, { attributes: ["id", "role", "is_active", "is_blocked"] });
    if (!user || !user.is_active || user.is_blocked) {
      await tokenRecord.destroy();
      return res.status(403).json({ message: "Your account has been suspended!" });
    }

    // Soft-revoke the old token (keep record for 30s grace period, don't hard-delete)
    // changePassword uses destroy() for security revocations — no grace period there.
    await tokenRecord.update({ is_revoked: true });

    const { accessToken, rawRefreshToken: newRawRefreshToken } = await issueTokenPair(user);

    res.cookie("refreshToken", newRawRefreshToken, getCookieOptions(REFRESH_TOKEN_MS));

    res.json({ accessToken });

    // Passive cleanup: remove old revoked/expired tokens for this user
    // (fire-and-forget — don't await so it doesn't slow down the response)
    refreshTokens.destroy({
      where: {
        userId: user.id,
        [Op.or]: [
          { expireAt: { [Op.lt]: new Date() } },
          {
            is_revoked: true,
            updatedAt: { [Op.lt]: new Date(Date.now() - ROTATION_GRACE_MS) },
          },
        ],
      },
    }).catch(() => {}); // silently ignore cleanup errors

  } catch (error) {
    res.status(401).json({ message: "Unauthorized!" });
  }
};

// ─── GET ME ───────────────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    const user = await Users.findOne({
      where: { id: req.user.id },
      attributes: { exclude: ["password"] },
      include: [{ model: user_profiles, as: "userProfile" }],
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

// ─── WITHDRAW (DELETE OWN ACCOUNT) ───────────────────────────────────────────
const withdraw = async (req, res) => {
  try {
    const userId = req.user.id;
    const { password, reason, feedback } = req.body;
    const deletionTasks = [];

    const user = await Users.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    const finalReason = reason || (user.role === "admin" ? "Admin Account Deletion" : "");
    if (!finalReason) {
      return res.status(400).json({ message: "Reason for account withdrawal is required." });
    }

    if (user.auth_provider === "local") {
      if (!password) {
        return res.status(400).json({ message: "Please provide your current password to confirm account withdrawal." });
      }
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(401).json({ message: "Incorrect password! Withdrawal cancelled." });
      }
    }

    // 1. Determine User Role for Survey
    let surveyRole = "student";
    const userProfile = await db.user_profiles.findOne({ where: { userId } });
    const userCoursesCount = await db.courses.count({ where: { teacherId: userId } });
    if (userCoursesCount > 0 || (userProfile && userProfile.is_verified)) {
      surveyRole = "instructor";
    } else if (user.role === "admin") {
      surveyRole = "admin";
    }

    // 2. Save Survey Anonymously
    await db.WithdrawalSurvey.create({
      role: surveyRole,
      reason: finalReason,
      feedback: feedback || null
    });

    const { deleteVideoAsset } = require("../utils/uploadToCloudinary");
    const cloudinary = require("../config/cloudinary");

    // 3. Process Courses & Deletion within Transaction
    await db.sequelize.transaction(async (t) => {
      const courses = await db.courses.findAll({ where: { teacherId: userId }, transaction: t });

      for (const course of courses) {
        const enrollmentsCount = await db.enrollments.count({ where: { courseId: course.id }, transaction: t });

        if (enrollmentsCount > 0) {
          // Retire course: clear teacherId so database doesn't cascade delete it, update status
          await course.update({
            teacherId: null,
            status: "retired"
          }, { transaction: t });
        } else {
          // Hard delete zero-enrollment courses and clean up files
          const sections = await db.sections.findAll({ where: { courseId: course.id }, transaction: t });
          const sectionIds = sections.map((s) => s.id);

          if (sectionIds.length > 0) {
            const lessons = await db.lessons.findAll({ where: { sectionId: { [Op.in]: sectionIds } }, transaction: t });
            const lessonIds = lessons.map((l) => l.id);

            if (lessonIds.length > 0) {
              await db.LessonProgress.destroy({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });

              const qaposts = await db.QaPost.findAll({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });
              const qapostIds = qaposts.map((q) => q.id);
              if (qapostIds.length > 0) {
                await db.QaReply.destroy({ where: { postId: { [Op.in]: qapostIds } }, transaction: t });
                await db.QaPost.destroy({ where: { id: { [Op.in]: qapostIds } }, transaction: t });
              }

              // Collect B2/Cloudinary video files for cleanup after commit
              for (const lesson of lessons) {
                if (lesson.videoPublicId) {
                  deletionTasks.push({
                    type: 'video',
                    url: lesson.videoUrl,
                    publicId: lesson.videoPublicId,
                    lessonId: lesson.id
                  });
                }
              }

              await db.lessons.destroy({ where: { id: { [Op.in]: lessonIds } }, transaction: t });
            }

            await db.sections.destroy({ where: { id: { [Op.in]: sectionIds } }, transaction: t });
          }

          const quizzes = await db.Quiz.findAll({ where: { courseId: course.id }, transaction: t });
          const quizIds = quizzes.map((q) => q.id);
          if (quizIds.length > 0) {
            await db.QuizQuestion.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
            await db.QuizAttempt.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
            await db.Quiz.destroy({ where: { id: { [Op.in]: quizIds } }, transaction: t });
          }

          await db.course_categories.destroy({ where: { courseId: course.id }, transaction: t });
          await db.enrollments.destroy({ where: { courseId: course.id }, transaction: t });
          await db.course_progress.destroy({ where: { courseId: course.id }, transaction: t });
          await db.payments.destroy({ where: { courseId: course.id }, transaction: t });
          await db.Review.destroy({ where: { courseId: course.id }, transaction: t });
          await db.Wishlist.destroy({ where: { courseId: course.id }, transaction: t });
          if (db.Certificate) await db.Certificate.destroy({ where: { courseId: course.id }, transaction: t });
          if (db.admin_notifications) await db.admin_notifications.destroy({ where: { courseId: course.id }, transaction: t });

          // Collect thumbnail for cleanup after commit
          if (course.thumbnailPublicId) {
            deletionTasks.push({
              type: 'thumbnail',
              publicId: course.thumbnailPublicId
            });
          }

          await course.destroy({ transaction: t });
        }
      }

      // ── Recruiter: handle job listings ────────────────────────────────────────
      // Jobs with existing candidate applications are orphaned (kept for candidates).
      // Jobs with no applications are hard-deleted along with their favorites.
      if (db.JobListing) {
        const jobListings = await db.JobListing.findAll({ where: { userId }, transaction: t });
        for (const job of jobListings) {
          const hasApplications = db.JobApplication
            ? await db.JobApplication.count({ where: { jobId: job.id }, transaction: t })
            : 0;

          if (hasApplications > 0) {
            // Keep the listing so candidates' applications are not lost — just orphan it
            await job.update({ userId: null, status: 'rejected' }, { transaction: t });
          } else {
            // No applications — safe to hard-delete with all its favorites
            await db.FavoriteJob.destroy({ where: { jobId: job.id }, transaction: t });
            if (db.JobCloseFeedback) await db.JobCloseFeedback.destroy({ where: { jobId: job.id }, transaction: t });
            await job.destroy({ transaction: t });
          }
        }
      }

      // ── Recruiter: destroy job applications submitted by this user as a candidate
      if (db.JobApplication) await db.JobApplication.destroy({ where: { userId }, transaction: t });

      await db.user_profiles.destroy({ where: { userId }, transaction: t });
      await db.OtpCode.destroy({ where: { userId }, transaction: t });
      await db.refreshTokens.destroy({ where: { userId }, transaction: t });
      // Keep payments and enrollments for financial audit records by nullifying userId reference
      await db.enrollments.update({ userId: null }, { where: { userId }, transaction: t });
      await db.course_progress.destroy({ where: { userId }, transaction: t });
      await db.payments.update({ userId: null }, { where: { userId }, transaction: t });
      await db.Review.destroy({ where: { userId }, transaction: t });
      await db.FavoriteJob.destroy({ where: { userId }, transaction: t }); // favorite jobs the user bookmarked
      await db.Wishlist.destroy({ where: { userId }, transaction: t });
      await db.QaReply.destroy({ where: { userId }, transaction: t });
      await db.QaPost.destroy({ where: { userId }, transaction: t });
      await db.QuizAttempt.destroy({ where: { userId }, transaction: t });
      if (db.Certificate) await db.Certificate.destroy({ where: { userId }, transaction: t });
      if (db.admin_notifications) await db.admin_notifications.destroy({ where: { userId }, transaction: t });
      if (db.TeacherPayout) await db.TeacherPayout.destroy({ where: { teacherId: userId }, transaction: t });

      await db.Users.destroy({ where: { id: userId }, transaction: t });

      t.afterCommit(() => {
        deletionTasks.forEach(task => {
          setImmediate(async () => {
            try {
              if (task.type === 'video') {
                await deleteVideoAsset(task.url, task.publicId);
              } else if (task.type === 'thumbnail') {
                await cloudinary.uploader.destroy(task.publicId);
              }
            } catch (err) {
              console.error(`[Cleanup] Withdraw: Failed to delete asset:`, err.message);
            }
          });
        });
      });
    });

    res.clearCookie("refreshToken", getCookieOptions());

    res.clearCookie("accessToken", getCookieOptions());

    res.json({ message: "Your account has been successfully deleted. We are sorry to see you go!" });
  } catch (error) {
    res.status(500).json({ message: error.message || "Internal server error" });
  }
};

// ─── GOOGLE OAUTH CALLBACK ────────────────────────────────────────────────────
const loginWIthGoogle = async (req, res) => {
  try {
    const user = req.user;

    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=user_not_found`);
    }

    const { Users } = require("../models");
    const dbUser = await Users.findByPk(user.id);
    if (!dbUser || !dbUser.is_active || dbUser.is_blocked) {
      return res.redirect(`${process.env.FRONTEND_URL}/login?error=suspended`);
    }

    const { accessToken, rawRefreshToken } = await issueTokenPair(user);

    // Set refresh token as httpOnly cookie
    res.cookie("refreshToken", rawRefreshToken, getCookieOptions(7 * 24 * 60 * 60 * 1000));

    // Set access token as httpOnly cookie (avoids exposing it in URL)
    res.cookie("oauthToken", accessToken, getCookieOptions(5 * 60 * 1000, "none"));

    // Redirect without the token in the URL
    res.redirect(`${process.env.FRONTEND_URL}/oauth-callback`);
  } catch (error) {
    res.redirect(`${process.env.FRONTEND_URL}/login?error=server_error`);
  }
};

/**
 * GET /auth/oauth-token
 * Frontend calls this immediately after the OAuth redirect to exchange
 * the short-lived httpOnly cookie for the accessToken in JSON.
 */
const getOAuthToken = async (req, res) => {
  try {
    const oauthToken = req.cookies.oauthToken;

    if (!oauthToken) {
      return res.status(401).json({ message: "OAuth token not found or already consumed" });
    }

    // Verify it is a valid access token
    jwt.verify(oauthToken, process.env.JWT_SECRET);

    // Clear the short-lived cookie
    res.clearCookie("oauthToken", getCookieOptions(undefined, "none"));

    res.json({ accessToken: oauthToken });
  } catch {
    res.status(401).json({ message: "Invalid or expired OAuth token" });
  }
};

module.exports = {
  register,
  login,
  logout,
  refreshTokenFunc,
  getMe,
  forgotPassword,
  changePassword,
  verifyForgotOtp,
  resetPassword,
  loginWIthGoogle,
  getOAuthToken,
  withdraw,
};
