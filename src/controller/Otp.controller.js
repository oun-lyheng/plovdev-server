const  jwt  = require("jsonwebtoken");
const { Users, OtpCode , refreshTokens } = require("../models");
const { generateOtp } = require("../utils/generateForUser");
const sendEmail = require("../utils/sendEmail");
const { getVerificationEmail } = require("../utils/emailTemplates");
const crypto = require("crypto");
const { REFRESH_TOKEN_MS } = require("../config/tokenConfig");

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const verifyOtp = async (req, res) => {
  try {
    const { userId, code } = req.body

    // find OTP in database
    const otp = await OtpCode.findOne({
      where: {
        userId,
        code,
        is_used: false
      }
    })

    if (!otp) {
      return res.status(400).json({ message: 'Invalid OTP code' })
    }

    // check if OTP is expired
    let currentDate = new Date()
    if (currentDate > otp.expireAt) {
      return res.status(400).json({ message: 'OTP code has expired' })
    }

    const user = await Users.findByPk(userId ) ;

    if (!user) {
      return res.status(404).json({
        message : "User not found!"
      })
    }

    // generate access token
    const accessToken = jwt.sign(
      { id: user.id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN }
    );

    // generate refresh token
    const refreshToken = jwt.sign(
      { id: user.id, role: user.role, salt: crypto.randomBytes(16).toString("hex") },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN }
    );

    const hashedRefreshToken = crypto.createHash("sha256").update(refreshToken).digest("hex");

    await refreshTokens.create({
      token: hashedRefreshToken,
      expireAt: new Date(Date.now() + REFRESH_TOKEN_MS),
      userId: user.id,
    });

    // mark OTP as used
    await otp.update({ is_used: true });
    // mark user as verified
    await user.update({ is_verified: true });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: REFRESH_TOKEN_MS,
    });

    res.json({
      message: "Email verified successfully and login successfully!",
      accessToken: accessToken,
    });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
}

const resendOtp = async (req, res) => {
  try {
    const { userId } = req.body

    if (!userId) {
      return res.status(400).json({ message: 'Please provide userId' })
    }

    // CHECK IF USER EXISTS
    const user = await Users.findOne({ where: { id: userId } })
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    // CHECK IF USER IS ALREADY VERIFIED
    if (user.is_verified) {
      return res.status(400).json({ message: 'User is already verified' })
    }

    // DELETE OLD OTP
    await OtpCode.destroy({ where: { userId } })

    // GENERATE NEW OTP
    const otpCode = generateOtp()

    // SEND EMAIL FIRST
    await sendEmail(
      user.email,
      'PlovDev - Verify Your Email',
      getVerificationEmail(user.fullName, otpCode)
    )

    // SAVE NEW OTP TO DATABASE
    await OtpCode.create({
      code: otpCode,
      userId: user.id,
      expireAt: new Date(Date.now() + 10 * 60 * 1000),
      is_used: false
    })

    res.json({ message: 'OTP resent successfully. Please check your email.' })

  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
}

module.exports = {
  verifyOtp,
  resendOtp
}
