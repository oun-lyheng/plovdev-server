const db = require("../models");
const { Users, OtpCode, refreshTokens , user_profiles} = db;

const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const validator = require("validator");

const { generateUsername, generateOtp } = require("../utils/generateForUser");
const sendEmail = require("../utils/sendEmail");
const { getVerificationEmail, getResetPasswordEmail } = require("../utils/emailTemplates");
const { Op, where } = require("sequelize");
const { token } = require("morgan");

// REGISTER
const register = async (req, res) => {
  try {
    const { fullName, email, password } = req.body;

    if (!fullName || !email || !password) {
      return res
        .status(400)
        .json({ message: "Please provide all required fields" });
    }

    // VALIDATE EMAIL
    if (!validator.isEmail(email)) {
      return res.status(400).json({ message: "Invalid email format" });
    }

    // VALIDATE PASSWORD
    if (
      !validator.isStrongPassword(password, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res.status(400).json({
        message:
          "Weak password: at least 8 length!",
      });
    }

    // CHECK EMAIL EXISTS
    const existingUser = await Users.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: "Email already in use" });
    }

    // GENERATE OTP FIRST
    const otpCode = generateOtp();

    // SEND EMAIL FIRST — before saving anything to database
    await sendEmail(
      email,
      "PlovDev - Verify Your Email",
      getVerificationEmail(fullName, otpCode)
    );

    // EMAIL SENT SUCCESSFULLY — now save to database
    const hashPassword = await bcrypt.hash(password, 10);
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
      message:
        "Registration successful. Please check your email for OTP verification.",
      userId: user.id,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// LOGIN
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await Users.findOne({ where: { email } });

    if (!user) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    if (user.auth_provider === "google") {
      return res.status(400).json({
        message: "This account uses Google login.",
      });
    }

    // add col is_active and is_blocked
    //    if (!user.is_active || user.is_blocked) {
    //   return res.status(403).json({ message: "Your account has been suspended!" })
    // }

    // COMPARE PASSWORD
    const isPasswordValid = await bcrypt.compare(password, user.password);
    // CHECK PASSWORD
    if (!isPasswordValid) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // CHECK IF USER VERIFIED EMAIL
    if (!user.is_verified) {
      return res
        .status(403)
        .json({ message: "Please verify your email before logging in" });
    }

    const accessToken = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN,
      },
    );

    // GENERATE REFRESH TOKEN
    const refreshToken = jwt.sign(
      { id: user.id, role: user.role, salt: Math.random().toString() },
      process.env.JWT_REFRESH_SECRET,
      {
        expiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
      },
    );

    // Delete or remove expired token
    await refreshTokens.destroy({
      where: {
        userId: user.id,
        [Op.or]: [{ expireAt: { [Op.lt]: new Date() } }, { is_revoked: true }],
      },
    });

    await refreshTokens.create({
      token: refreshToken,
      expireAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      userId: user.id,
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.json({
      message: "Login successful",
      accessToken: accessToken,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// LOGOUT
const logout = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(400).json({ message: "Refresh token is required!" });
    }

    // LOGOUT CURRENTLY DEVICE ONLY
    const deleteToken = await refreshTokens.destroy({
      where: { token: refreshToken },
    });

    if (!deleteToken) {
      return res
        .status(404)
        .json({ message: "Token not found or already revoked!" });
    }

    // CLEAR COOKIE
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    res.clearCookie("accessToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    res.json({ message: "Logout successful" });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const changePassword = async (req, res) => {
  try {
    //  use id from JWT
    const userId = req.user.id;
    const { oldPassword, newPassword } = req.body;

    const user = await Users.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    // VERIFY OLD PASSWORD
    const isMatch = await bcrypt.compare(oldPassword.trim(), user.password);
    if (!isMatch) {
      return res.status(404).json({ message: "Incorrect old password!" });
    }

    // VALIDATE THE PASSWORD
    if (
      !validator.isStrongPassword(newPassword, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res.status(400).json({
        message:
          "Weak password: at least 8 length!",
      });
    }

    // UPDATE PASSWORD
    const hashPassword = await bcrypt.hash(newPassword.trim(), 10);
    await user.update({ password: hashPassword });

    // revoke the token to secure the user account
    await refreshTokens.update({ is_revoked: true }, { where: { userId } });

    res.json({
      message: "Password changed successfully!",
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required!" });
    }

    // CHECK IF USER EXISTS
    const user = await Users.findOne({ where: { email } });
    if (!user) {
      return res.status(404).json({ message: "Email not found!" });
    }

    // GENERATE OTP
    const otpCode = generateOtp();

    // SEND EMAIL FIRST
    await sendEmail(
      email,
      "PlovDev - Reset Your Password",
      getResetPasswordEmail(user.fullName, otpCode)
    );

    // DELETE OLD OTP
    await OtpCode.destroy({ where: { userId: user.id } });

    // SAVE NEW OTP
    await OtpCode.create({
      code: otpCode,
      userId: user.id,
      expireAt: new Date(Date.now() + 10 * 60 * 1000),
      is_used: false,
    });

    res.json({
      message: "Password reset code sent to your email!",
      userId: user.id,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const verifyForgotOtp = async (req, res) => {
  try {
    const { userId, code } = req.body;

    if (!userId || !code) {
      return res
        .status(400)
        .json({ message: "Please provide userId and code!" });
    }

    // FIND OTP
    const otp = await OtpCode.findOne({
      where: { userId, code, is_used: false },
    });

    if (!otp) {
      return res.status(400).json({ message: "Invalid OTP code!" });
    }

    // CHECK IF EXPIRED
    if (new Date() > otp.expireAt) {
      return res.status(400).json({ message: "OTP code has expired!" });
    }

    // MARK OTP AS USED
    await otp.update({ is_used: true });

    const resetToken = jwt.sign({ userId }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN,
    });

    console.log("resetToken generated:", resetToken);

    const resetTokenInCookie = res.cookie("resetToken", resetToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 15 * 60 * 1000,
    });

    console.log("resetTokenInCookie", resetTokenInCookie);
    console.log("cookie set!");

    res.json({
      message: "OTP verified successfully. You can now reset your password.",
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// RESET PASSWORD
const resetPassword = async (req, res) => {
  try {
    console.log("cookies:", req.cookies);
    console.log("resetToken:", req.cookies.resetToken);
    const { newPassword } = req.body;
    const resetToken = req.cookies.resetToken;

    if (!newPassword) {
      return res
        .status(400)
        .json({ message: "Please provide userId and new password!" });
    }

    // VALIDATE NEW PASSWORD
    if (
      !validator.isStrongPassword(newPassword, {
        minLength: 8,
        minUppercase: 0,
        minLowercase: 0,
        minNumbers: 0,
        minSymbols: 0,
      })
    ) {
      return res
        .status(400)
        .json({ message: "Weak password: at least 8 length!" });
    }

    let userId;
    try {
      const decode = jwt.verify(resetToken, process.env.JWT_SECRET);
      userId = decode.userId;
    } catch (error) {
      return res
        .status(400)
        .json({ message: "Invalid or expired reset token!" });
    }

    // CHECK IF USER EXISTS
    const user = await Users.findOne({
      where: { id: userId },
      attributes: ["id"],
    });
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    // HASH NEW PASSWORD
    const hashPassword = await bcrypt.hash(newPassword, 10);

    // UPDATE PASSWORD
    await Users.update({ password: hashPassword }, { where: { id: userId } });

    await refreshTokens.destroy({ where: { userId } });

    const accessToken = jwt.sign(
      { id: userId, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN },
    );

    const newRefreshToken = jwt.sign(
      { id: userId, role: user.role, salt: Math.random().toString() },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN },
    );

    // SAVE NEW REFRESH TOKEN
    await refreshTokens.create({
      token: newRefreshToken,
      expireAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userId,
    });

    // SET REFRESH TOKEN COOKIE
    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // CLEAR RESET TOKEN COOKIE
    res.clearCookie("resetToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    res.json({
      message: "Password reset successfully. Please login again.",
      accessToken,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// REFRESH TOKEN
const refreshTokenFunc = async (req, res) => {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(400).json({ message: "Refresh token is required!" });
    }

    const token = await refreshTokens.findOne({
      where: {
        token: refreshToken,
        is_revoked: false,
        expireAt: { [Op.gt]: new Date() },
      },
    });

    if (!token) {
      return res
        .status(404)
        .json({ message: "Token not found or already revoked!" });
    }

    // VERIFY REFRESH TOKEN
    jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET,
      async (err, decoded) => {
        if (err) {
          return res.status(401).json({ message: "Invalid refresh token!" });
        }

        // delete refresh token for clean database
        await token.destroy();

        const newAccessToken = jwt.sign(
          { id: decoded.id, role: decoded.role },
          process.env.JWT_SECRET,
          { expiresIn: process.env.JWT_EXPIRES_IN },
        );

        const newRefreshToken = jwt.sign(
          { id: decoded.id, role: decoded.role, salt: Math.random().toString() },
          process.env.JWT_REFRESH_SECRET,
          { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN },
        );

        await refreshTokens.create({
          token: newRefreshToken,
          expireAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          userId: decoded.id,
        });

        res.cookie("refreshToken", newRefreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        res.json({
          accessToken: newAccessToken,
        });
      },
    );
  } catch (error) {
    res.status(401).json({ messageError: error.message });
  }
};

// GET ME
const getMe = async (req, res) => {
  try {
    const user = await Users.findOne({
      where: { id: req.user.id },
      attributes: { exclude: ["password"] },
      include : [{model : user_profiles , as : "userProfile"}]
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ user });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// WITHDRAW (DELETE OWN ACCOUNT)
const withdraw = async (req, res) => {
  try {
    const userId = req.user.id;
    const { password } = req.body;

    const user = await Users.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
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

    // Cascade delete user profile and all associated entries inside a transaction
    await db.sequelize.transaction(async (t) => {
      // 1. Get course IDs for courses owned by this user
      const courses = await db.courses.findAll({ where: { teacherId: userId }, transaction: t });
      const courseIds = courses.map(c => c.id);

      if (courseIds.length > 0) {
        // Get section IDs
        const sections = await db.sections.findAll({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        const sectionIds = sections.map(s => s.id);

        if (sectionIds.length > 0) {
          // Get lesson IDs
          const lessons = await db.lessons.findAll({ where: { sectionId: { [Op.in]: sectionIds } }, transaction: t });
          const lessonIds = lessons.map(l => l.id);

          if (lessonIds.length > 0) {
            // Delete lesson progress
            await db.LessonProgress.destroy({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });
            
            // Get QA posts
            const qaposts = await db.QaPost.findAll({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });
            const qapostIds = qaposts.map(q => q.id);
            if (qapostIds.length > 0) {
              await db.QaReply.destroy({ where: { postId: { [Op.in]: qapostIds } }, transaction: t });
              await db.QaPost.destroy({ where: { id: { [Op.in]: qapostIds } }, transaction: t });
            }

            // Delete lessons
            await db.lessons.destroy({ where: { id: { [Op.in]: lessonIds } }, transaction: t });
          }

          // Delete sections
          await db.sections.destroy({ where: { id: { [Op.in]: sectionIds } }, transaction: t });
        }

        // Get quizzes in these courses
        const quizzes = await db.Quiz.findAll({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        const quizIds = quizzes.map(q => q.id);
        if (quizIds.length > 0) {
          await db.QuizQuestion.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
          await db.QuizAttempt.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
          await db.Quiz.destroy({ where: { id: { [Op.in]: quizIds } }, transaction: t });
        }

        // Delete course associations
        await db.course_categories.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        await db.enrollments.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        await db.course_progress.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        await db.payments.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        await db.Review.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        await db.Wishlist.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        if (db.Certificate) {
          await db.Certificate.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        }
        if (db.admin_notifications) {
          await db.admin_notifications.destroy({ where: { courseId: { [Op.in]: courseIds } }, transaction: t });
        }

        // Delete courses
        await db.courses.destroy({ where: { id: { [Op.in]: courseIds } }, transaction: t });
      }

      // 2. Delete all records directly referencing userId
      await db.user_profiles.destroy({ where: { userId }, transaction: t });
      await db.OtpCode.destroy({ where: { userId }, transaction: t });
      await db.refreshTokens.destroy({ where: { userId }, transaction: t });
      await db.enrollments.destroy({ where: { userId }, transaction: t });
      await db.course_progress.destroy({ where: { userId }, transaction: t });
      await db.payments.destroy({ where: { userId }, transaction: t });
      await db.Review.destroy({ where: { userId }, transaction: t });
      await db.FavoriteJob.destroy({ where: { userId }, transaction: t });
      await db.Wishlist.destroy({ where: { userId }, transaction: t });
      await db.QaReply.destroy({ where: { userId }, transaction: t });
      await db.QaPost.destroy({ where: { userId }, transaction: t });
      await db.QuizAttempt.destroy({ where: { userId }, transaction: t });
      
      if (db.Certificate) {
        await db.Certificate.destroy({ where: { userId }, transaction: t });
      }
      if (db.admin_notifications) {
        await db.admin_notifications.destroy({ where: { userId }, transaction: t });
      }
      if (db.TeacherPayout) {
        await db.TeacherPayout.destroy({ where: { teacherId: userId }, transaction: t });
      }

      // 3. Delete the user
      await db.Users.destroy({ where: { id: userId }, transaction: t });
    });

    // Clear session cookies
    res.clearCookie("refreshToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    res.clearCookie("accessToken", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });

    res.json({ message: "Your account has been successfully deleted. We are sorry to see you go!" });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// LOGIN WITH GOOGLE
const loginWIthGoogle = async (req, res) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(404).json({
        message: "User not found!",
      });
      // FOR FRONTEND
      //  return res.redirect(`http://localhost:5173/login?error=user_not_found`);
    }

    // generate access token
    const accesstoken = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN,
      },
    );

    // generate refresh token
    const refreshToken = jwt.sign(
      { id: user.id, role: user.role, salt: Math.random().toString() },
      process.env.JWT_REFRESH_SECRET,
      {
        expiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
      },
    );

    // create refresh token
    await refreshTokens.create({
      token: refreshToken,
      expireAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      userId: user.id,
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // redirect to frontend
    res.redirect(`${process.env.FRONTEND_URL}/?token=${accesstoken}`);
  } catch (error) {
    res.redirect(`${process.env.FRONTEND_URL}/login?error=server_error`);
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
  withdraw,
};
