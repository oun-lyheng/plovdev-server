require('dotenv').config();
const logger = require('./src/utils/logger');
const express = require('express')
const morgan = require('morgan');
const passport = require("passport") ;
const { Op } = require('sequelize');
const { sequelize, refreshTokens } = require('./src/models');
const cron = require('node-cron');
const cors =  require("cors")
const cookieParser = require("cookie-parser")
const compression = require("compression")
require("./src/config/passport")
const { startPayoutCron, runPayoutsCalculationJob } = require('./src/utils/payoutCron');
const { startJobCron, runExpiredJobsJob } = require('./src/utils/jobCron');
const http = require('http');
const { initSocket } = require('./src/utils/socket');

const app = express()
app.use(compression())
// Note: helmet removed — its X-Frame-Options: SAMEORIGIN breaks ABA PayWay plugin

const server = http.createServer(app);
const io = initSocket(server);

// Share io instance with all requests
app.use((req, res, next) => {
  req.io = io;
  next();
});

io.on('connection', (socket) => {
  console.log('Client connected to socket:', socket.id);

  socket.on('join-thread', (postId) => {
    socket.join(`thread-${postId}`);
    console.log(`Socket ${socket.id} joined room thread-${postId}`);
  });

  socket.on('leave-thread', (postId) => {
    socket.leave(`thread-${postId}`);
    console.log(`Socket ${socket.id} left room thread-${postId}`);
  });

  socket.on('join-lesson', (lessonId) => {
    socket.join(`lesson-${lessonId}`);
    console.log(`Socket ${socket.id} joined room lesson-${lessonId}`);
  });

  socket.on('leave-lesson', (lessonId) => {
    socket.leave(`lesson-${lessonId}`);
    console.log(`Socket ${socket.id} left room lesson-${lessonId}`);
  });

  socket.on('join-teacher', (teacherId) => {
    socket.join(`teacher-${teacherId}`);
    console.log(`Socket ${socket.id} joined room teacher-${teacherId}`);
  });

  socket.on('leave-teacher', (teacherId) => {
    socket.leave(`teacher-${teacherId}`);
    console.log(`Socket ${socket.id} left room teacher-${teacherId}`);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected from socket:', socket.id);
  });
});

app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(morgan('dev'));
app.use(passport.initialize())
app.use(cookieParser()); 
const port = process.env.PORT || 3000;

const frontendUrl = process.env.FRONTEND_URL;
const wwwFrontendUrl = frontendUrl 
  ? (frontendUrl.includes('://www.') ? frontendUrl.replace('://www.', '://') : frontendUrl.replace('://', '://www.')) 
  : null;

const allowedOrigins = [
  frontendUrl,
  wwwFrontendUrl,
  process.env.NGROK_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
].filter(Boolean).map(url => url.trim().replace(/\/$/, ""));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.trim().replace(/\/$/, "");
    if (allowedOrigins.includes(normalizedOrigin) || normalizedOrigin.endsWith('.ngrok-free.dev') || normalizedOrigin.endsWith('.vercel.app') || normalizedOrigin.startsWith('chrome-extension://')) {
      callback(null, true);
    } else {
      console.warn(`Origin blocked by CORS: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  exposedHeaders: ['Authorization'],
  maxAge: 86400
}));

app.set("trust proxy" , 1)

// Swagger api docs
const swaggerUi = require('swagger-ui-express');
const swaggerFile = require('./swagger-output.json');
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerFile));

const authRoutes = require('./src/routes/Auth.route');
app.use('/api/v1', authRoutes);

const otpRoutes = require('./src/routes/Otp.route');
app.use('/api/v1', otpRoutes);

const adminRoutes = require('./src/routes/Admin.route');
app.use('/api/v1/admin', adminRoutes);

const telegramRoutes = require('./src/routes/Telegram.route');
app.use('/telegram', telegramRoutes);

const teacherRoutes = require('./src/routes/UserProfile.route');
app.use('/api/v1', teacherRoutes);

const instructorRoutes = require('./src/routes/Instructor.route');
app.use('/api/v1', instructorRoutes);

const courseRoutes = require('./src/routes/Courses.route');
app.use('/api/v1', courseRoutes);

const sectionRoutes = require('./src/routes/Section.route');
app.use('/api/v1', sectionRoutes);

const lessonRoutes = require('./src/routes/Lesson.route');
app.use('/api/v1', lessonRoutes);

const categoryRoutes = require('./src/routes/Categories.route');
app.use('/api/v1', categoryRoutes);

const quizRoutes = require('./src/routes/Quiz.routes');
app.use('/api/v1', quizRoutes);

const courseProgressRoutes = require('./src/routes/CourseProgress.routes');
app.use('/api/v1', courseProgressRoutes);

const paymentRoutes = require('./src/routes/Payment.routes');
app.use('/api/v1', paymentRoutes);

const adminNotificationRoutes = require('./src/routes/AdminNotification.routes');
app.use('/api/v1/admin/notifications', adminNotificationRoutes);

const enrollmentRoutes = require('./src/routes/Enrollment.routes');
app.use('/api/v1/enrollments', enrollmentRoutes);

const certificateRoutes = require('./src/routes/Certificate.route');
app.use('/api/v1', certificateRoutes);

const jobListingRoutes = require('./src/routes/JobListing.routes');
app.use('/api/v1', jobListingRoutes);

const favoriteRoutes = require('./src/routes/Favorite.routes');
app.use('/api/v1', favoriteRoutes);

const uploadJobRoutes = require('./src/routes/UploadJob.route');
app.use('/api/v1', uploadJobRoutes);

const uploadRoutes = require('./src/routes/Upload.route');
app.use('/api/v1', uploadRoutes);

const reviewRoutes = require('./src/routes/Review.routes');
app.use('/api/v1', reviewRoutes);



// TESTING THE BACKEND HEALTH
app.get("/health" , (req , res) => {
  try {
      res.json({
        message : "Backend is good!"
      })
  } catch (error) {
    res.status(500).json({
      message : error.message
    })
  }
})

app.get("/" , (req , res) => {
  try {
      res.json({
        message : "Welcome to PlovDev Backend!"
      })
  } catch (error) {
    res.status(500).json({
      message : error.message
    })
  }
})

// CLEAUP EXPIRED TOKENS EVERY AT MIDNIGHT
// THIS ONE IS IS USE FOR TO DELETE THE TOKEN THAT HAS BEEN EXPIRED
const isFirstInstance = process.env.NODE_APP_INSTANCE === undefined || process.env.NODE_APP_INSTANCE === '0';

if (isFirstInstance) {
  cron.schedule('0 0 * * *', async () => {
    try {
      const deleted = await refreshTokens.destroy({
        where: {
          [Op.or]: [
            { expireAt: { [Op.lt]: new Date() } }, // expired
            { is_revoked: true }                    // revoked but not expired yet
          ]
        }
      });
      console.log(`Cleaned up ${deleted} tokens`);
    } catch (error) {
      console.error('Cleanup failed:', error.message);
    }
  });
}


//  GLOBAL ERROR HANDLING MIDDLEWARE 
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || "Internal Server Error";

  // Handle Sequelize validation or unique constraint errors cleanly
  if (err.name === 'SequelizeUniqueConstraintError' || err.name === 'SequelizeValidationError') {
    return res.status(400).json({
      status: 'fail',
      message: err.errors?.[0]?.message || "Database validation failed"
    });
  }

  res.status(statusCode).json({
    status: statusCode >= 400 && statusCode < 500 ? "fail" : "error",
    message: message,
    // Stack trace shows only in development mode to save your terminal space
    ...(process.env.NODE_ENV === "development" && { stack: err.stack })
  });
});

// Sync courses totalStudents count on startup
const syncCourseStudentCounts = async () => {
  try {
    await sequelize.query(`
      UPDATE "courses"
      SET "totalStudents" = (
        SELECT COALESCE(COUNT(*), 0)
        FROM "enrollments"
        WHERE "enrollments"."courseId" = "courses"."id"
      );
    `);
    logger.info("Synchronized courses totalStudents counts with enrollments table.");
  } catch (error) {
    logger.error("Failed to synchronize course student counts: " + error.message);
  }
};

// Start background monthly payout scheduler and run on startup for instant updates
if (isFirstInstance) {
  startPayoutCron();
  runPayoutsCalculationJob();
  startJobCron();
  runExpiredJobsJob();
} else {
  logger.info(`[Startup] Skipping background crons and startup payout calculation on PM2 instance ${process.env.NODE_APP_INSTANCE}`);
}

if (process.env.NODE_ENV !== "test") {
  server.listen(port, () => {
    logger.info(`Running on port: ${port}`)
  })
}

module.exports = { app, server };
