const jwt = require("jsonwebtoken");
const { Users, enrollments, courses } = require("../models"); // top-level import (not per-request)
const Redis = require("ioredis");

let redisClient = null;
if (process.env.REDIS_URL) {
  try {
    redisClient = new Redis(process.env.REDIS_URL);
    redisClient.on("error", (err) => {
      console.error("[Auth Middleware Redis Error]:", err.message);
    });
  } catch (err) {
    console.error("[Auth Middleware] Redis connection failed:", err.message);
  }
}

// ─── AUTHENTICATE TOKEN ───────────────────────────────────────────────────────
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers["authorization"];

    if (!authHeader) {
      return res.status(401).json({ message: "Authorization header is missing!" });
    }

    const token = authHeader.split(" ")[1]; // Bearer <token>
    if (!token) {
      return res.status(401).json({ message: "Token is missing!" });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      // Do NOT leak JWT internals (expiry reason, algorithm, etc.)
      return res.status(401).json({ message: "Invalid or expired token!" });
    }

    // Check JWT blacklist in Redis
    if (redisClient) {
      try {
        const isBlacklisted = await redisClient.get(`blacklist:${token}`);
        if (isBlacklisted) {
          return res.status(401).json({ message: "Token is invalid or expired (logged out)!" });
        }
      } catch (err) {
        console.error("[Auth Middleware] Blacklist check failed:", err.message);
      }
    }

    const user = await Users.findByPk(decoded.id, {
      attributes: ["id", "is_active", "is_blocked", "role", "fullName", "userName", "password_changed_at"],
    });

    if (!user) {
      return res.status(401).json({ message: "User not found!" });
    }

    if (!user.is_active || user.is_blocked) {
      return res.status(403).json({ message: "Your account has been suspended!" });
    }

    // Reject access tokens issued BEFORE a password change / reset
    // JWT iat is in seconds; password_changed_at is a JS Date (ms)
    if (user.password_changed_at) {
      const tokenIssuedAt = decoded.iat * 1000;
      if (tokenIssuedAt < user.password_changed_at.getTime()) {
        return res.status(401).json({ message: "Session expired. Please login again." });
      }
    }

    req.user = {
      id: decoded.id,
      role: user.role,
      fullName: user.fullName,
      userName: user.userName,
    };

    next();
  } catch {
    // Generic error — do NOT expose error.message in production
    return res.status(401).json({ message: "Unauthorized!" });
  }
};

// ─── AUTHORIZE ROLES ───────────────────────────────────────────────────────────
// Must always be used AFTER authenticateToken middleware.
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized!" });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Access denied! Insufficient permissions." });
    }
    next();
  };
};

const isAdmin = authorizeRoles("admin");

// ─── IS ENROLLED ──────────────────────────────────────────────────────────────
const isEnrolled = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { courseId } = req.params;

    const course = await courses.findByPk(courseId);
    if (course && course.teacherId && String(course.teacherId) === String(userId)) {
      const isReviewRoute = (req.method === 'POST' && (
        req.baseUrl.includes('/reviews') || 
        req.originalUrl.includes('/reviews') || 
        req.path.includes('/reviews')
      ));
      if (isReviewRoute) {
        return res.status(403).json({ message: "You cannot review your own course." });
      }
      return next();
    }

    const enrollment = await enrollments.findOne({ where: { userId, courseId } });

    if (!enrollment) {
      return res.status(403).json({ message: "You are not enrolled in this course!" });
    }

    next();
  } catch {
    res.status(500).json({ message: "Internal server error" });
  }
};

const isInstructor = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized!" });
    }
    // Admins bypass instructor checks
    if (req.user.role === 'admin') {
      return next();
    }
    const { user_profiles } = require("../models");
    const profile = await user_profiles.findOne({ where: { userId: req.user.id } });
    if (!profile || !profile.is_verified) {
      return res.status(403).json({ message: "Access denied! Instructor verification required." });
    }
    next();
  } catch {
    res.status(500).json({ message: "Internal server error" });
  }
};

module.exports = {
  authenticateToken,
  authorizeRoles,
  isAdmin,
  isEnrolled,
  isInstructor,
};
