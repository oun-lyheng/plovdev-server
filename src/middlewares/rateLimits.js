const rateLimit = require("express-rate-limit");
const RedisStore = require("rate-limit-redis").default;
const Redis = require("ioredis");

let rateLimitStore;
if (process.env.REDIS_URL) {
  try {
    const client = new Redis(process.env.REDIS_URL);
    client.on("error", (err) => {
      console.error("[RateLimiter Redis Error]:", err.message);
    });
    rateLimitStore = new RedisStore({
      sendCommand: (...args) => client.call(...args),
    });
    console.log("[RateLimiter] Redis store initialized successfully.");
  } catch (err) {
    console.error("[RateLimiter] Failed to initialize Redis store:", err.message);
  }
}

 const loginLimiter = rateLimit({
  windowMs: 3 * 60 * 1000, // 3 minutes
  max: 10, // max 10 attempts
  store: rateLimitStore,
  message: {
    message: "Too many login attempts, please try again after 3 minutes"
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // max 5 attempts
  store: rateLimitStore,
  message: {
    message: "Too many requests. Please try again after 15 minutes"
  }
});

const otpVerificationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // max 5 attempts
  store: rateLimitStore,
  message: {
    message: "Too many verification attempts. Please try again after 15 minutes"
  }
});

const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // max 60 attempts
  store: rateLimitStore,
  message: {
    message: "Too many requests. Please try again after 1 minute"
  }
});

module.exports = {
  loginLimiter,
  authLimiter,
  otpVerificationLimiter,
  webhookLimiter
};