const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const { sequelize, JobListing, courses, Users, TeacherPayout, sections, lessons, categories, enrollments, payments, Certificate, user_profiles, Quiz, QuizQuestion } = require('../models');
const AppError = require('../utils/appError');
const sendEmail = require('../utils/sendEmail');
const { getPayoutReceiptEmail } = require('../utils/emailTemplates');
const { uploadBufferImageToCloudinary } = require('../utils/uploadToCloudinary');
const { isUserOnline, getOnlineUsers } = require('../utils/socket');

// Approve Job Listing
const approveJob = async (req, res) => {
    const { id } = req.params;
    const job = await JobListing.findByPk(id);

    if (!job) {
        throw new AppError('Job not found', 404);
    }

    await job.update({ status: 'published', publishedAt: new Date() });

    // Notify recruiter
    if (job.userId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Job Approved",
                message: `Your job listing "${job.title}" has been approved and published!`,
                is_read: false,
                userId: req.user.id,
                courseId: null,
                recipientId: job.userId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(job.userId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify recruiter on job approve:", notifErr.message);
        }
    }

    res.status(200).json({
        status: 'success',
        message: 'Job approved successfully',
        data: job
    });
};

// Reject Job Listing
const rejectJob = async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
        throw new AppError('Rejection reason is required', 400);
    }

    const job = await JobListing.findByPk(id);

    if (!job) {
        throw new AppError('Job not found', 404);
    }

    await job.update({ status: 'rejected', rejected_reason: reason, rejectedAt: new Date() });

    // Notify recruiter
    if (job.userId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Job Rejected",
                message: `Your job listing "${job.title}" has been rejected. Reason: ${reason}`,
                is_read: false,
                userId: req.user.id,
                courseId: null,
                recipientId: job.userId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(job.userId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify recruiter on job reject:", notifErr.message);
        }
    }

    res.status(200).json({
        status: 'success',
        message: 'Job rejected successfully',
        data: job
    });
};

// Request Changes for Job Listing
const requestChangeJob = async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
        throw new AppError('Change request reason is required', 400);
    }

    const job = await JobListing.findByPk(id);

    if (!job) {
        throw new AppError('Job not found', 404);
    }

    await job.update({ status: 'rejected', rejected_reason: `Change Request: ${reason}`, rejectedAt: new Date() });

    // Notify recruiter
    if (job.userId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Job Change Request",
                message: `Change requested for your job listing "${job.title}". Feedback: ${reason}`,
                is_read: false,
                userId: req.user.id,
                courseId: null,
                recipientId: job.userId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(job.userId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify recruiter on job change request:", notifErr.message);
        }
    }

    res.status(200).json({
        status: 'success',
        message: 'Job change request submitted successfully',
        data: job
    });
};

// Get Dashboard Statistics and Lists
const getDashboardStats = async (req, res) => {
    // 1. Stats Card calculations
    const totalUsers = await Users.count();
    const totalCourses = await courses.count();
    
    // Total Students = Users with role 'user' who are not verified, not course creators, and not pending instructors
    const totalStudents = await Users.count({
        where: {
            role: 'user',
            id: {
                [Op.notIn]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                    UNION
                    SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false
                )`)
            }
        }
    });

    // Total Instructors = Users who are verified in profiles OR have created courses
    const totalInstructors = await Users.count({
        where: {
            role: 'user',
            id: {
                [Op.in]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                )`)
            }
        }
    });
    
    const revenueSum = await payments.sum('amount', { where: { status: 'APPROVED' } });
    const totalRevenue = revenueSum ? parseFloat(revenueSum) : 0.00;

    const totalPaidOutSum = await TeacherPayout.sum('netPayout', { where: { status: 'APPROVED' } });
    const totalPaidOut = totalPaidOutSum ? parseFloat(totalPaidOutSum) : 0.00;
    const profit = parseFloat((totalRevenue - totalPaidOut).toFixed(2));
    
    const openJobs = await JobListing.count({ where: { status: 'published' } });
    const retiredCourses = await courses.count({ where: { status: 'retired' } });

    // Calculate monthly revenue for the last 6 months dynamically
    const last6Months = [];
    for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setDate(1); // Set to 1st of month to avoid month-end overflow bugs (e.g. May 31st to February)
        d.setMonth(d.getMonth() - i);
        const year = d.getFullYear();
        const month = d.getMonth(); // 0-indexed
        
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        last6Months.push({
            month: monthNames[month],
            year: year,
            monthNum: month + 1, // 1-indexed
            val: 0
        });
    }

    const startDate = new Date(last6Months[0].year, last6Months[0].monthNum - 1, 1);

    const monthlyStats = await payments.findAll({
        where: {
            status: 'APPROVED',
            [Op.or]: [
                { paid_at: { [Op.gte]: startDate } },
                {
                    paid_at: null,
                    createdAt: { [Op.gte]: startDate }
                }
            ]
        },
        attributes: [
            [sequelize.literal('COALESCE(EXTRACT(YEAR FROM COALESCE("paid_at", "createdAt")), 0)'), 'year'],
            [sequelize.literal('COALESCE(EXTRACT(MONTH FROM COALESCE("paid_at", "createdAt")), 0)'), 'month'],
            [sequelize.fn('SUM', sequelize.col('amount')), 'total']
        ],
        group: [
            sequelize.literal('COALESCE(EXTRACT(YEAR FROM COALESCE("paid_at", "createdAt")), 0)'),
            sequelize.literal('COALESCE(EXTRACT(MONTH FROM COALESCE("paid_at", "createdAt")), 0)')
        ],
        raw: true
    });

    monthlyStats.forEach(stat => {
        const pYear = parseInt(stat.year, 10);
        const pMonth = parseInt(stat.month, 10);
        const target = last6Months.find(m => m.year === pYear && m.monthNum === pMonth);
        if (target) {
            target.val = parseFloat(stat.total || 0);
        }
    });

    const revenueTrend = last6Months.map(m => ({
        month: m.month,
        val: m.val
    }));

    // 2. Fetch Lists (Top Courses, Top Instructors, Top Students)
    const topCourses = await courses.findAll({
        limit: 6,
        order: [['totalStudents', 'DESC']],
        attributes: ['id', 'title_en', 'thumbnailUrl', 'totalStudents'],
        include: [
            {
                model: categories,
                as: 'category',
                attributes: ['id', 'name'],
                through: { attributes: [] }
            }
        ]
    });

    const topInstructors = await Users.findAll({
        where: {
            role: 'user',
            id: {
                [Op.in]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                )`)
            }
        },
        attributes: [
            'id',
            'fullName',
            'userName',
            'email',
            [
                sequelize.literal('(SELECT COALESCE(SUM("totalStudents"), 0) FROM "courses" WHERE "courses"."teacherId" = "Users"."id")'),
                'totalInstructorStudents'
            ]
        ],
        include: [
            {
                model: user_profiles,
                as: 'userProfile',
                required: false,
                attributes: ['profileUrl']
            }
        ],
        order: [[sequelize.literal('"totalInstructorStudents"'), 'DESC']],
        limit: 6
    });

    const topStudents = await Users.findAll({
        where: {
            role: 'user',
            id: {
                [Op.notIn]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                    UNION
                    SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false
                )`)
            }
        },
        attributes: [
            'id',
            'fullName',
            'userName',
            'email',
            [
                sequelize.literal('(SELECT COUNT(*) FROM "enrollments" WHERE "enrollments"."userId" = "Users"."id")'),
                'enrolledCoursesCount'
            ],
            [
                sequelize.literal('(SELECT COUNT(*) FROM "certificates" WHERE "certificates"."userId" = "Users"."id")'),
                'certificatesCount'
            ]
        ],
        include: [
            {
                model: user_profiles,
                as: 'userProfile',
                required: false,
                attributes: ['profileUrl']
            }
        ],
        order: [[sequelize.literal('"enrolledCoursesCount"'), 'DESC']],
        limit: 6,
        subQuery: false
    });

    const pendingJobs = await JobListing.findAll({
        where: { status: 'pending review' },
        attributes: ['id', 'title', 'company_name', 'createdAt', 'updatedAt']
    });

    const pendingCourses = await courses.findAll({
        where: { status: 'pending review' },
        attributes: ['id', 'title_en', 'createdAt']
    });

    const pendingPayouts = await TeacherPayout.findAll({
        where: { status: 'PENDING' },
        attributes: ['id', 'netPayout', 'createdAt'],
        include: [{ model: Users, as: 'teacher', attributes: ['fullName'] }]
    });

    const todayISO = new Date().toISOString();

    const pendingEvents = [
        ...pendingJobs.map(job => ({
            id: `job-${job.id}`,
            type: 'job',
            title: `Job Approval: ${job.title} (${job.company_name})`,
            date: todayISO,
            submittedAt: job.updatedAt || job.createdAt
        })),
        ...pendingCourses.map(course => ({
            id: `course-${course.id}`,
            type: 'course',
            title: `Course Review: ${course.title_en}`,
            date: todayISO,
            submittedAt: course.createdAt
        })),
        ...pendingPayouts.map(payout => ({
            id: `payout-${payout.id}`,
            type: 'payout',
            title: `Payout Request: $${parseFloat(payout.netPayout || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${payout.teacher?.fullName || 'Unknown'})`,
            date: todayISO,
            submittedAt: payout.createdAt
        }))
    ];

    res.status(200).json({
        status: 'success',
        message: 'Dashboard metrics and lists retrieved successfully',
        data: {
            stats: {
                totalUsers,
                totalCourses,
                totalStudents,
                totalInstructors,
                totalRevenue,
                profit,
                openJobs,
                revenueTrend,
                retiredCourses
            },
            lists: {
                topCourses,
                topInstructors,
                topStudents
            },
            pendingEvents
        }
    });
};

// Get User List for Admin with Stats & Filters
const getAdminUsers = async (req, res) => {
    const { page = 1, limit = 10, search, role, status } = req.query;
    const offset = (page - 1) * limit;

    // Fetch online users list once asynchronously
    const onlineUserIds = await getOnlineUsers();

    // 1. Calculate stats for the top cards
    const totalUsers = await Users.count();
    const totalInstructors = await Users.count({
        where: {
            role: 'user',
            id: {
                [Op.in]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                )`)
            }
        }
    });
    const totalStudents = await Users.count({
        where: {
            role: 'user',
            id: {
                [Op.notIn]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                    UNION
                    SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false
                )`)
            }
        }
    });
    const blockedUsers = await Users.count({ where: { is_blocked: true } });

    // 2. Build where clause
    const whereClause = {};

    if (search) {
        whereClause[Op.or] = [
            { fullName: { [Op.iLike]: `%${search}%` } },
            { email: { [Op.iLike]: `%${search}%` } }
        ];
    }

    const idConditions = [];

    if (status) {
        if (status === 'active') {
            whereClause.is_blocked = false;
            idConditions.push({ [Op.in]: onlineUserIds.length > 0 ? onlineUserIds : [''] });
        } else if (status === 'inactive') {
            whereClause.is_blocked = false;
            if (onlineUserIds.length > 0) {
                idConditions.push({ [Op.notIn]: onlineUserIds });
            }
        } else if (status === 'blocked') {
            whereClause.is_blocked = true;
        }
    }

    if (role) {
        if (role === 'admin') {
            whereClause.role = 'admin';
        } else if (role === 'instructor') {
            whereClause.role = 'user';
            idConditions.push(
                { [Op.in]: sequelize.literal('(SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true UNION SELECT "teacherId" FROM "courses")') },
                { [Op.notIn]: sequelize.literal('(SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false)') }
            );
        } else if (role === 'pending_instructor') {
            whereClause.role = 'user';
            idConditions.push({
                [Op.in]: sequelize.literal('(SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false)')
            });
        } else if (role === 'student') {
            whereClause.role = 'user';
            idConditions.push({
                [Op.notIn]: sequelize.literal(`(
                    SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
                    UNION
                    SELECT "teacherId" FROM "courses"
                    UNION
                    SELECT "userId" FROM "user_profiles" WHERE "accountNumber" IS NOT NULL AND "is_verified" = false
                )`)
            });
        }
    }

    if (idConditions.length > 0) {
        whereClause.id = {
            [Op.and]: idConditions
        };
    }

    const { count, rows: allUsers } = await Users.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['createdAt', 'DESC']],
        attributes: ['id', 'fullName', 'userName', 'email', 'role', 'is_active', 'is_blocked', 'createdAt'],
        include: [
            {
                model: user_profiles,
                as: 'userProfile',
                attributes: ['id', 'profileUrl', 'is_verified', 'accountNumber', 'payoutAccount', 'accountName', 'khqr_url']
            }
        ]
    });

    // Fetch all unique teacherIds to map user roles correctly in memory
    const teacherCourses = await courses.findAll({
        attributes: ['teacherId'],
        group: ['teacherId'],
        raw: true
    });
    const teacherIdsSet = new Set(teacherCourses.map(c => c.teacherId));

    // Map rows to add virtual fields (like role = 'Instructor'/'Student'/'Pending Instructor')
    const mappedUsers = allUsers.map(u => {
        let userRole = 'Student';
        if (u.role === 'admin') {
            userRole = 'Admin';
        } else if (u.userProfile && u.userProfile.accountNumber && !u.userProfile.is_verified) {
            userRole = 'Pending Instructor';
        } else if (teacherIdsSet.has(u.id) || (u.userProfile && u.userProfile.is_verified)) {
            userRole = 'Instructor';
        }

        return {
            id: u.id,
            fullName: u.fullName,
            userName: u.userName,
            email: u.email,
            profileUrl: u.userProfile?.profileUrl || null,
            role: userRole,
            is_active: u.is_active,
            is_blocked: u.is_blocked,
            is_online: onlineUserIds.includes(u.id),
            createdAt: u.createdAt,
            // Pass payout details for the admin verification display
            payoutAccount: u.userProfile?.payoutAccount || null,
            accountNumber: u.userProfile?.accountNumber || null,
            accountName: u.userProfile?.accountName || null,
            khqrUrl: u.userProfile?.khqr_url || null
        };
    });

    res.status(200).json({
        status: 'success',
        message: 'Admin users retrieved successfully',
        data: {
            stats: {
                totalUsers,
                totalStudents,
                totalInstructors,
                blockedUsers
            },
            pagination: {
                total: count,
                page: parseInt(page),
                totalPages: Math.ceil(count / limit),
                limit: parseInt(limit)
            },
            users: mappedUsers
        }
    });
};

// Toggle Block/Unblock User
const toggleBlockUser = async (req, res) => {
    const { id } = req.params;
    const user = await Users.findByPk(id);

    if (!user) {
        throw new AppError('User not found', 404);
    }

    const newBlockedState = !user.is_blocked;
    await user.update({ is_blocked: newBlockedState });

    res.status(200).json({
        status: 'success',
        message: `User has been successfully ${newBlockedState ? 'blocked' : 'unblocked'}`,
        data: {
            id: user.id,
            fullName: user.fullName,
            is_blocked: user.is_blocked
        }
    });
};

// Delete User
const deleteUser = async (req, res) => {
    const { id } = req.params;
    const userId = id;
    const db = require('../models');

    const user = await db.Users.findByPk(userId);

    if (!user) {
        throw new AppError('User not found', 404);
    }

    const deletionTasks = [];

    // Process Courses & Deletion within Transaction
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

      // Recruiter: handle job listings
      if (db.JobListing) {
        const jobListings = await db.JobListing.findAll({ where: { userId }, transaction: t });
        for (const job of jobListings) {
          const hasApplications = db.JobApplication
            ? await db.JobApplication.count({ where: { jobId: job.id }, transaction: t })
            : 0;

          if (hasApplications > 0) {
            await job.update({ userId: null, status: 'rejected' }, { transaction: t });
          } else {
            await db.FavoriteJob.destroy({ where: { jobId: job.id }, transaction: t });
            if (db.JobCloseFeedback) await db.JobCloseFeedback.destroy({ where: { jobId: job.id }, transaction: t });
            await job.destroy({ transaction: t });
          }
        }
      }

      if (db.JobApplication) await db.JobApplication.destroy({ where: { userId }, transaction: t });

      await db.user_profiles.destroy({ where: { userId }, transaction: t });
      await db.OtpCode.destroy({ where: { userId }, transaction: t });
      await db.refreshTokens.destroy({ where: { userId }, transaction: t });
      await db.enrollments.update({ userId: null }, { where: { userId }, transaction: t });
      await db.course_progress.destroy({ where: { userId }, transaction: t });
      await db.payments.update({ userId: null }, { where: { userId }, transaction: t });
      await db.Review.destroy({ where: { userId }, transaction: t });
      await db.FavoriteJob.destroy({ where: { userId }, transaction: t });
      await db.Wishlist.destroy({ where: { userId }, transaction: t });
      await db.QaReply.destroy({ where: { userId }, transaction: t });
      await db.QaPost.destroy({ where: { userId }, transaction: t });
      await db.QuizAttempt.destroy({ where: { userId }, transaction: t });
      if (db.Certificate) await db.Certificate.destroy({ where: { userId }, transaction: t });
      if (db.admin_notifications) await db.admin_notifications.destroy({ where: { userId }, transaction: t });
      if (db.TeacherPayout) await db.TeacherPayout.destroy({ where: { teacherId: userId }, transaction: t });

      await db.Users.destroy({ where: { id: userId }, transaction: t });

      if (deletionTasks.length > 0) {
        const { deleteVideoAsset } = require("../utils/uploadToCloudinary");
        const cloudinary = require("../config/cloudinary");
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
                console.error(`[Cleanup] DeleteUser: Failed to delete asset:`, err.message);
              }
            });
          });
        });
      }
    });

    res.status(200).json({
        status: 'success',
        message: 'User deleted successfully'
    });
};

// Admin Create User (Add User)
const adminCreateUser = async (req, res) => {
    const { fullName, email, password, role } = req.body;

    if (!fullName || !email || !password) {
        throw new AppError('Please provide fullName, email and password', 400);
    }

    const existingUser = await Users.findOne({ where: { email } });
    if (existingUser) {
        throw new AppError('Email already in use', 400);
    }

    const bcrypt = require('bcryptjs');
    const hashPassword = await bcrypt.hash(password, 10);
    const { generateUsername } = require('../utils/generateForUser');
    const userName = await generateUsername(fullName);

    const user = await Users.create({
        fullName,
        userName,
        email,
        password: hashPassword,
        role: role || 'user',
        is_verified: true, // admin created users are auto-verified
        auth_provider: 'local'
    });

    res.status(201).json({
        status: 'success',
        message: 'User created successfully',
        data: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            role: user.role
        }
    });
};

// Get All Courses for Admin Dashboard (with Stats & Pagination)
const getAdminCourses = async (req, res) => {
    const { page = 1, limit = 10, status, search, categoryId, priceType } = req.query;
    const offset = (page - 1) * limit;

    // 1. Build where clause
    const whereClause = {};

    if (status) {
        whereClause.status = status;
    } else {
        whereClause.status = {
            [Op.ne]: 'draft'
        };
    }

    if (categoryId) {
        const parsedId = parseInt(categoryId);
        if (isNaN(parsedId)) {
            throw new AppError('Invalid category ID', 400);
        }
        whereClause.id = {
            [Op.in]: sequelize.literal(`(SELECT "courseId" FROM "course_categories" WHERE "categoryId" = ${parsedId})`)
        };
    }

    if (priceType) {
        if (priceType === 'free') {
            whereClause.price = 0;
        } else if (priceType === 'paid') {
            whereClause.price = { [Op.gt]: 0 };
        }
    }

    if (search) {
        // Safe parameterization: Fetch matching teacher IDs first using standard Sequelize search queries
        const matchingTeachers = await Users.findAll({
            where: {
                [Op.or]: [
                    { fullName: { [Op.iLike]: `%${search}%` } },
                    { email: { [Op.iLike]: `%${search}%` } }
                ]
            },
            attributes: ['id'],
            raw: true
        });
        const matchingTeacherIds = matchingTeachers.map(t => t.id);

        whereClause[Op.or] = [
            { title_en: { [Op.iLike]: `%${search}%` } },
            { teacherId: { [Op.in]: matchingTeacherIds } }
        ];
    }

    // 2. Get stats for dashboard top cards (excluding drafts)
    const totalCourses = await courses.count({ where: { status: { [Op.ne]: 'draft' } } });
    const publishedCourses = await courses.count({ where: { status: 'published' } });
    const pendingCourses = await courses.count({ where: { status: 'pending review' } });
    const archivedCourses = await courses.count({ where: { status: 'archived' } });
    const draftCourses = await courses.count({ where: { status: 'draft' } });
    const changeRequestCourses = await courses.count({
      where: {
        status: 'rejected',
        rejected_reason: { [Op.iLike]: 'Change Request:%' }
      }
    });
    const rejectedCourses = await courses.count({
      where: {
        status: 'rejected',
        [Op.or]: [
          { rejected_reason: { [Op.is]: null } },
          { rejected_reason: { [Op.notILike]: 'Change Request:%' } }
        ]
      }
    });
    const retiredCourses = await courses.count({ where: { status: 'retired' } });

    // 3. Query all courses with pagination and associations
    const { count, rows: allCourses } = await courses.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName', 'email'],
          include: [
            {
              model: user_profiles,
              as: 'userProfile',
              attributes: ['profileUrl']
            }
          ]
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name'],
          through: { attributes: [] }
        }
      ]
    });

    res.status(200).json({
        status: 'success',
        message: 'Admin courses retrieved successfully',
        data: {
            stats: {
                totalCourses,
                publishedCourses,
                pendingCourses,
                archivedCourses,
                draftCourses,
                changeRequestCourses,
                rejectedCourses,
                retiredCourses
            },
            pagination: {
                total: count,
                page: parseInt(page),
                totalPages: Math.ceil(count / limit),
                limit: parseInt(limit)
            },
            courses: allCourses
        }
    });
};

// Get Course Details by ID for Admin Review (includes videoUrl)
const getAdminCourseById = async (req, res) => {
    const { id } = req.params;

    const course = await courses.findOne({
        where: { id },
        include: [
            {
                model: Users,
                as: 'teacher',
                attributes: ['id', 'fullName', 'userName', 'email']
            },
            {
                model: categories,
                as: 'category',
                attributes: ['id', 'name'],
                through: { attributes: [] }
            },
            {
                model: sections,
                as: 'sections',
                separate: true,
                order: [['position', 'ASC']],
                include: [
                    {
                        model: lessons,
                        as: 'lessons',
                        separate: true,
                        order: [['position', 'ASC']],
                        attributes: ['id', 'title', 'videoUrl', 'videoPublicId', 'duration_secs', 'is_free_preview', 'position']
                    },
                    {
                        model: Quiz,
                        as: 'quiz',
                        required: false,
                        attributes: ['id', 'title'],
                        include: [
                            {
                                model: QuizQuestion,
                                as: 'questions',
                                attributes: ['id', 'question', 'options', 'correct_answer', 'explanation', 'position'],
                                order: [['position', 'ASC']]
                            }
                        ]
                    }
                ]
            }
        ]
    });

    if (!course) {
        throw new AppError('Course not found', 404);
    }

    res.status(200).json({
        status: 'success',
        message: 'Admin course details retrieved successfully',
        data: course
    });
};

// Approve Submitted Course
const approveCourse = async (req, res) => {
    const { id } = req.params;
    const course = await courses.findByPk(id);

    if (!course) {
        throw new AppError('Course not found', 404);
    }

    await course.update({ status: 'published' });

    // Notify teacher
    if (course.teacherId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Course Approved",
                message: `Your course "${course.title_en}" has been approved and published!`,
                is_read: false,
                userId: req.user.id,
                courseId: course.id,
                recipientId: course.teacherId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(course.teacherId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify teacher on course approve:", notifErr.message);
        }
    }

    // Create Then Fetch Pattern
    const updatedCourse = await courses.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Course approved and published successfully',
        data: updatedCourse
    });
};

// Reject Submitted Course with Reason
const rejectCourse = async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
        throw new AppError('Rejection reason is required', 400);
    }

    const course = await courses.findByPk(id);

    if (!course) {
        throw new AppError('Course not found', 404);
    }

    await course.update({ status: 'rejected', rejected_reason: reason });

    // Notify teacher
    if (course.teacherId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Course Rejected",
                message: `Your course "${course.title_en}" has been rejected. Reason: ${reason}`,
                is_read: false,
                userId: req.user.id,
                courseId: course.id,
                recipientId: course.teacherId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(course.teacherId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify teacher on course reject:", notifErr.message);
        }
    }

    // Create Then Fetch Pattern
    const updatedCourse = await courses.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Course rejected successfully',
        data: updatedCourse
    });
};

// Request Changes for Submitted Course
const requestChangeCourse = async (req, res) => {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason) {
        throw new AppError('Change request reason is required', 400);
    }

    const course = await courses.findByPk(id);

    if (!course) {
        throw new AppError('Course not found', 404);
    }

    await course.update({ status: 'rejected', rejected_reason: `Change Request: ${reason}` });

    // Notify teacher
    if (course.teacherId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Course Change Request",
                message: `Change requested for your course "${course.title_en}". Feedback: ${reason}`,
                is_read: false,
                userId: req.user.id,
                courseId: course.id,
                recipientId: course.teacherId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(course.teacherId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify teacher on course change request:", notifErr.message);
        }
    }

    // Create Then Fetch Pattern
    const updatedCourse = await courses.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Course change request submitted successfully',
        data: updatedCourse
    });
};

// Get All Courses Pending Review
const getPendingCourses = async (req, res) => {
    const pendingCourses = await courses.findAll({
        where: { status: 'pending review' },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Pending review courses retrieved successfully',
        data: pendingCourses
    });
};

// Approve Teacher Payout
const approvePayout = async (req, res) => {
    const { id } = req.params;
    let receiptUrl = req.body.receipt_url;

    // Check if a transaction image receipt was uploaded via multipart/form-data
    if (req.file) {
        const uploadResult = await uploadBufferImageToCloudinary(req.file.buffer, {
            folder: "plovdev/payouts",
            format: "webp"
        });
        receiptUrl = uploadResult.secure_url;
    }

    const payout = await TeacherPayout.findByPk(id);

    if (!payout) {
        throw new AppError('Payout request not found', 404);
    }

    const amountPaid = req.body.amountPaid ? parseFloat(req.body.amountPaid) : null;
    const finalPayoutAmount = (amountPaid !== null && !isNaN(amountPaid)) ? amountPaid : parseFloat(payout.netPayout);

    await payout.update({
        status: 'APPROVED',
        paidAt: new Date(),
        netPayout: finalPayoutAmount,
        receipt_url: receiptUrl || payout.receipt_url || null
    });

    // Auto-generate a new PENDING payout request for the remaining balance, if any
    const teacherId = payout.teacherId;
    const teacherCourses = await courses.findAll({
        where: { teacherId },
        attributes: ['id']
    });
    const courseIds = teacherCourses.map(c => c.id);
    let totalEarned = 0;
    if (courseIds.length > 0) {
        const totalEarnedSum = await payments.sum('teacherPayout', {
            where: {
                courseId: { [Op.in]: courseIds },
                status: 'APPROVED'
            }
        });
        totalEarned = totalEarnedSum ? parseFloat(totalEarnedSum) : 0.00;
    }

    const totalApprovedPayoutsSum = await TeacherPayout.sum('netPayout', {
        where: {
            teacherId,
            status: 'APPROVED'
        }
    });
    const totalApprovedPayouts = totalApprovedPayoutsSum ? parseFloat(totalApprovedPayoutsSum) : 0.00;
    
    const remainingBalance = Math.max(0, totalEarned - totalApprovedPayouts);
    
    if (remainingBalance > 0.01) {
        const profile = await user_profiles.findOne({ where: { userId: teacherId } });
        const existingPending = await TeacherPayout.findOne({
            where: {
                teacherId,
                status: { [Op.in]: ['PENDING', 'Processing'] }
            }
        });
        if (existingPending) {
            await existingPending.update({
                netPayout: remainingBalance,
                totalEarned: remainingBalance
            });
        } else {
            await TeacherPayout.create({
                periodMonth: new Date(),
                totalEarned: remainingBalance,
                commissionDeducted: 0.00,
                netPayout: remainingBalance,
                status: 'PENDING',
                payment_method: profile?.payoutAccount || 'ABA',
                teacherId
            });
        }
    }

    // Create Then Fetch Pattern
    const updatedPayout = await TeacherPayout.findOne({
        where: { id },
        include: [{ 
            model: Users, 
            as: 'teacher', 
            attributes: ['id', 'fullName', 'userName', 'email'] 
        }]
    });

    // Send email receipt to teacher
    if (updatedPayout && updatedPayout.teacher && updatedPayout.teacher.email) {
        // Calculate the billing period range for this payout
        const previousApprovedPayout = await TeacherPayout.findOne({
            where: {
                teacherId: updatedPayout.teacherId,
                status: 'APPROVED',
                id: { [Op.ne]: updatedPayout.id },
                paidAt: { [Op.lt]: updatedPayout.paidAt || new Date() }
            },
            order: [['paidAt', 'DESC']]
        });

        const teacherUser = await Users.findByPk(updatedPayout.teacherId);
        const teacherProfile = await user_profiles.findOne({ where: { userId: updatedPayout.teacherId } });
        const accountCreatedDate = teacherProfile?.createdAt || teacherUser?.createdAt || new Date();

        const startDate = previousApprovedPayout 
            ? new Date(previousApprovedPayout.paidAt || previousApprovedPayout.createdAt)
            : accountCreatedDate;
            
        if (previousApprovedPayout) {
            startDate.setDate(startDate.getDate() + 1);
        }
        const endDate = updatedPayout.paidAt || new Date();

        const formatDate = (dateVal) => {
            if (!dateVal) return "";
            const d = new Date(dateVal);
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            return `${monthNames[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
        };

        const billingPeriod = `${formatDate(startDate)} - ${formatDate(endDate)}`;

        await sendEmail(
            updatedPayout.teacher.email,
            `PlovDev - Payout Transfer Receipt (#REQ-${updatedPayout.id})`,
            getPayoutReceiptEmail(updatedPayout.teacher.fullName, updatedPayout, billingPeriod)
        );
    }
    // Notify teacher via real-time dashboard notification
    if (payout.teacherId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Payout Approved",
                message: `Your payout request for $${finalPayoutAmount} has been approved and processed!`,
                is_read: false,
                userId: req.user.id,
                courseId: null,
                recipientId: payout.teacherId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(payout.teacherId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify teacher on payout approve:", notifErr.message);
        }
    }

    res.status(200).json({
        status: 'success',
        message: 'Payout request approved and processed successfully',
        data: updatedPayout
    });
};

// Reject Teacher Payout
const rejectPayout = async (req, res) => {
    const { id } = req.params;

    const payout = await TeacherPayout.findByPk(id);

    if (!payout) {
        throw new AppError('Payout request not found', 404);
    }

    await payout.update({
        status: 'REJECTED'
    });

    // Notify teacher via real-time dashboard notification
    if (payout.teacherId) {
        try {
            const { admin_notifications } = require('../models');
            const notification = await admin_notifications.create({
                title: "Payout Rejected",
                message: `Your payout request for $${payout.netPayout} has been rejected.`,
                is_read: false,
                userId: req.user.id,
                courseId: null,
                recipientId: payout.teacherId
            });

            const populatedNotification = await admin_notifications.findOne({
                where: { id: notification.id },
                include: [
                    { model: Users, as: "user", attributes: { exclude: ["password"] } }
                ]
            });
            const { sendUserNotification } = require('../utils/socket');
            sendUserNotification(payout.teacherId, populatedNotification);
        } catch (notifErr) {
            console.error("Failed to notify teacher on payout reject:", notifErr.message);
        }
    }

    // Create Then Fetch Pattern
    const updatedPayout = await TeacherPayout.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Payout request rejected successfully',
        data: updatedPayout
    });
};

// Reset Teacher Payout to PENDING
const resetPayout = async (req, res) => {
    const { id } = req.params;

    const payout = await TeacherPayout.findByPk(id);

    if (!payout) {
        throw new AppError('Payout request not found', 404);
    }

    await payout.update({
        status: 'PENDING'
    });

    // Create Then Fetch Pattern
    const updatedPayout = await TeacherPayout.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Payout request reset to pending successfully',
        data: updatedPayout
    });
};

// Get All Payout Requests Pending Review
const getPendingPayouts = async (req, res) => {
    const pendingPayouts = await TeacherPayout.findAll({
        where: { status: 'PENDING' },
        include: [{ 
            model: Users, 
            as: 'teacher', 
            attributes: ['id', 'fullName', 'userName', 'email'],
            include: [
                {
                    model: user_profiles,
                    as: 'userProfile',
                    attributes: ['id', 'accountName', 'accountNumber', 'khqr_url']
                }
            ]
        }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Pending payout requests retrieved successfully',
        data: pendingPayouts
    });
};

// Get All Payments for Admin
const getAdminPayments = async (req, res) => {
    const { page = 1, limit = 10, status, search } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = status ? { status } : {};

    if (search) {
        whereClause[Op.or] = [
            { '$user.fullName$': { [Op.iLike]: `%${search}%` } },
            { '$user.email$': { [Op.iLike]: `%${search}%` } },
            { '$course.title_en$': { [Op.iLike]: `%${search}%` } }
        ];
    }

    const { count, rows: allPayments } = await payments.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['createdAt', 'DESC']],
        subQuery: search ? false : undefined,
        include: [
            {
                model: Users,
                as: 'user',
                attributes: ['id', 'fullName', 'userName', 'email']
            },
            {
                model: courses,
                as: 'course',
                attributes: ['id', 'title_en']
            }
        ]
    });

    res.status(200).json({
        status: 'success',
        message: 'Admin payments retrieved successfully',
        data: {
            pagination: {
                total: count,
                page: parseInt(page),
                totalPages: Math.ceil(count / limit),
                limit: parseInt(limit)
            },
            payments: allPayments
        }
    });
};

// Refund student payment
const refundPayment = async (req, res) => {
    const { id } = req.params;

    const payment = await payments.findByPk(id);

    if (!payment) {
        throw new AppError('Payment record not found', 404);
    }

    if (payment.is_refunded) {
        throw new AppError('Payment has already been refunded', 400);
    }

    await payment.update({
        is_refunded: true,
        refundedAt: new Date(),
        status: 'REFUNDED'
    });

    res.status(200).json({
        status: 'success',
        message: 'Payment refunded successfully',
        data: payment
    });
};

// Get All Teacher Payout Requests with Stats & Pagination (Dashboard View)
const getAdminPayouts = async (req, res) => {
    const { page = 1, limit = 10, status, search } = req.query;
    const offset = (page - 1) * limit;

    // Get stats for top cards matching Image 6
    const pendingRequestsCount = await TeacherPayout.count({ where: { status: 'PENDING' } });
    
    const amountToPaySum = await TeacherPayout.sum('netPayout', { where: { status: 'PENDING' } });
    const amountToPay = amountToPaySum ? parseFloat(amountToPaySum) : 0.00;

    const totalPaidOutSum = await TeacherPayout.sum('netPayout', { where: { status: 'APPROVED' } });
    const totalPaidOut = totalPaidOutSum ? parseFloat(totalPaidOutSum) : 0.00;

    const totalRevenueSum = await payments.sum('amount', { where: { status: 'APPROVED' } });
    const totalRevenue = totalRevenueSum ? parseFloat(totalRevenueSum) : 0.00;

    const profit = parseFloat((totalRevenue - totalPaidOut).toFixed(2));

    const whereClause = status ? { status } : {};

    if (search) {
        whereClause[Op.or] = [
            { '$teacher.fullName$': { [Op.iLike]: `%${search}%` } },
            { '$teacher.email$': { [Op.iLike]: `%${search}%` } }
        ];
    }

    const { count, rows: payouts } = await TeacherPayout.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['createdAt', 'DESC']],
        subQuery: search ? false : undefined,
        include: [
            {
                model: Users,
                as: 'teacher',
                attributes: ['id', 'fullName', 'userName', 'email'],
                include: [
                    {
                        model: user_profiles,
                        as: 'userProfile',
                        attributes: ['id', 'accountName', 'accountNumber', 'khqr_url', 'profileUrl']
                    }
                ]
            }
        ]
    });

    // Dynamically calculate and attach the teacher's pending/unpaid balance for each payout row
    const payoutsWithDetails = [];
    for (const payout of payouts) {
        const payoutJson = payout.toJSON();
        if (payoutJson.teacher) {
            const teacherId = payoutJson.teacher.id;

            // 1. Get all courses owned by this teacher
            const teacherCourses = await courses.findAll({
                where: { teacherId },
                attributes: ['id']
            });
            const courseIds = teacherCourses.map(c => c.id);

            let totalEarned = 0;
            if (courseIds.length > 0) {
                // Sum approved payout revenue generated by all courses of this teacher
                const totalEarnedSum = await payments.sum('teacherPayout', {
                    where: {
                        courseId: { [Op.in]: courseIds },
                        status: 'APPROVED'
                    }
                });
                totalEarned = totalEarnedSum ? parseFloat(totalEarnedSum) : 0.00;
            }

            // 2. Sum approved payouts that have already been paid out to this teacher
            const totalApprovedPayoutsSum = await TeacherPayout.sum('netPayout', {
                where: {
                    teacherId,
                    status: 'APPROVED'
                }
            });
            const totalApprovedPayouts = totalApprovedPayoutsSum ? parseFloat(totalApprovedPayoutsSum) : 0.00;

            // Balance is the teacher's net earnings minus approved payouts
            const liveBalance = Math.max(0, totalEarned - totalApprovedPayouts);
            payoutJson.teacher.balance = liveBalance;
            payoutJson.teacher.lifetimeEarnings = totalEarned;

            // Sync the pending request netPayout in real-time if it differs from the live balance
            if (payoutJson.status === 'PENDING') {
                if (liveBalance <= 0.01) {
                    await payout.destroy();
                    continue;
                } else if (parseFloat(payoutJson.netPayout) !== liveBalance) {
                    await payout.update({ netPayout: liveBalance });
                    payoutJson.netPayout = liveBalance;
                }
            }
        } else {
            payoutJson.teacher = { balance: 0.00 };
        }
        payoutsWithDetails.push(payoutJson);
    }

    res.status(200).json({
        status: 'success',
        message: 'Admin payouts retrieved successfully',
        data: {
            stats: {
                pendingRequests: pendingRequestsCount || 0,
                amountToPay,
                totalPaidOut,
                totalRevenue,
                profit
            },
            pagination: {
                total: count,
                page: parseInt(page),
                totalPages: Math.ceil(count / limit),
                limit: parseInt(limit)
            },
            payouts: payoutsWithDetails
        }
    });
};

// Get All Jobs for Admin Dashboard (with Stats & Pagination)
const getAdminJobs = async (req, res) => {
    const { page = 1, limit = 10, status, search } = req.query;
    const offset = (page - 1) * limit;

    // Get stats for top cards matching Image 1/3
    const pendingHRSubmissions = await JobListing.count({ where: { status: 'pending review' } });
    const activePublishedJobs = await JobListing.count({ where: { status: 'published' } });
    const changeRequests = await JobListing.count({ where: { status: 'rejected' } });
    const totalCompanies = await JobListing.count({
        distinct: true,
        col: 'company_name'
    });

    const whereClause = status ? { status } : {};

    if (search) {
        whereClause[Op.or] = [
            { title: { [Op.iLike]: `%${search}%` } },
            { company_name: { [Op.iLike]: `%${search}%` } }
        ];
    }

    const { count, rows: jobs } = await JobListing.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['updatedAt', 'DESC']]
    });

    res.status(200).json({
        status: 'success',
        message: 'Admin jobs retrieved successfully',
        data: {
            stats: {
                pendingHRSubmissions,
                activePublishedJobs,
                totalCompanies,
                changeRequests
            },
            pagination: {
                total: count,
                page: parseInt(page),
                totalPages: Math.ceil(count / limit),
                limit: parseInt(limit)
            },
            jobs
        }
    });
};

// Get Job Details by ID for Admin Review
const getAdminJobById = async (req, res) => {
    const { id } = req.params;
    const job = await JobListing.findByPk(id);

    if (!job) {
        throw new AppError('Job listing not found', 404);
    }

    res.status(200).json({
        status: 'success',
        message: 'Admin job details retrieved successfully',
        data: job
    });
};

// Delete Job Post
const deleteJob = async (req, res) => {
    const { id } = req.params;
    const job = await JobListing.findByPk(id);

    if (!job) {
        throw new AppError('Job listing not found', 404);
    }

    await job.destroy();

    res.status(200).json({
        status: 'success',
        message: 'Job listing deleted successfully'
    });
};

const SETTINGS_FILE_PATH = path.join(__dirname, '../config/adminSettings.json');

const getSettingsData = () => {
    const defaultSettings = {
        systemLanguage: 'English & Khmer (Default)',
        emailNewCourse: true,
        emailPayoutRequest: true
    };
    try {
        if (!fs.existsSync(SETTINGS_FILE_PATH)) {
            const dir = path.dirname(SETTINGS_FILE_PATH);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(defaultSettings, null, 2));
            return defaultSettings;
        }
        const data = fs.readFileSync(SETTINGS_FILE_PATH, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        return defaultSettings;
    }
};

const getAdminSettings = async (req, res) => {
    const settings = getSettingsData();
    res.status(200).json({
        status: 'success',
        message: 'Admin settings retrieved successfully',
        data: settings
    });
};

const updateAdminSettings = async (req, res) => {
    const { systemLanguage, emailNewCourse, emailPayoutRequest } = req.body;
    const settings = getSettingsData();

    if (systemLanguage !== undefined) settings.systemLanguage = systemLanguage;
    if (emailNewCourse !== undefined) settings.emailNewCourse = !!emailNewCourse;
    if (emailPayoutRequest !== undefined) settings.emailPayoutRequest = !!emailPayoutRequest;

    fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(settings, null, 2));

    res.status(200).json({
        status: 'success',
        message: 'Admin settings updated successfully',
        data: settings
    });
};

const getAdminUserById = async (req, res) => {
    const { id } = req.params;

    const user = await Users.findOne({
        where: { id },
        attributes: ['id', 'fullName', 'userName', 'email', 'phoneNumber', 'gender', 'role', 'is_active', 'is_blocked', 'is_verified', 'createdAt'],
        include: [
            {
                model: user_profiles,
                as: 'userProfile',
                attributes: ['id', 'profileUrl', 'bio', 'accountName', 'accountNumber', 'khqr_url', 'commissionRate']
            }
        ]
    });

    if (!user) {
        throw new AppError('User not found', 404);
    }

    // Fetch created courses (if any)
    const createdCourses = await courses.findAll({
        where: { teacherId: id },
        attributes: ['id', 'title_en', 'thumbnailUrl', 'price', 'status', 'totalStudents', 'createdAt']
    });

    // Fetch enrolled courses
    const enrolledCourses = await enrollments.findAll({
        where: { userId: id },
        include: [
            {
                model: courses,
                as: 'course',
                attributes: ['id', 'title_en', 'thumbnailUrl', 'price'],
                include: [
                    {
                        model: Users,
                        as: 'teacher',
                        attributes: ['id', 'fullName']
                    }
                ]
            }
        ]
    });

    const isTeacher = createdCourses.length > 0;
    const mappedUser = {
        ...user.toJSON(),
        role: user.role === 'admin' ? 'Admin' : (isTeacher ? 'Teacher' : 'Student')
    };

    res.status(200).json({
        status: 'success',
        message: 'Admin user details retrieved successfully',
        data: {
            user: mappedUser,
            createdCourses,
            enrolledCourses
        }
    });
};

// Approve Instructor Profile Verification
const approveInstructor = async (req, res) => {
    const { id } = req.params; // userId
    const profile = await user_profiles.findOne({ where: { userId: id } });

    if (!profile) {
        throw new AppError('Instructor profile not found', 404);
    }

    await profile.update({ is_verified: true });

    res.status(200).json({
        status: 'success',
        message: 'Instructor verified and approved successfully.',
        data: profile
    });
};

// Get All Account Withdrawal Surveys
const getWithdrawalSurveys = async (req, res) => {
    const db = require('../models');
    const surveys = await db.WithdrawalSurvey.findAll({
        order: [['createdAt', 'DESC']]
    });
    res.status(200).json({
        status: 'success',
        message: 'Withdrawal surveys retrieved successfully',
        data: surveys
    });
};

// Purge Retired Course permanently (and B2/Cloudinary assets)
const purgeCourse = async (req, res) => {
    const { id } = req.params;
    const db = require('../models');
    const { courses, sections, lessons, enrollments, payments, LessonProgress } = db;

    const course = await courses.findOne({
        where: { id, status: 'retired' }
    });

    if (!course) {
        throw new AppError('Retired course not found', 404);
    }

    const { deleteVideoAsset } = require("../utils/uploadToCloudinary");
    const cloudinary = require("../config/cloudinary");

    const deletionTasks = [];

    // 1. Gather all sections and lessons assets
    const allSections = await sections.findAll({ where: { courseId: id } });
    const sectionIds = allSections.map(s => s.id);
    if (sectionIds.length > 0) {
        const allLessons = await lessons.findAll({ where: { sectionId: { [Op.in]: sectionIds } } });
        for (let lesson of allLessons) {
            if (lesson.videoPublicId) {
                deletionTasks.push({
                    type: 'video',
                    url: lesson.videoUrl,
                    publicId: lesson.videoPublicId
                });
            }
        }
    }

    // 2. Gather thumbnail asset
    if (course.thumbnailPublicId) {
        deletionTasks.push({
            type: 'thumbnail',
            publicId: course.thumbnailPublicId
        });
    }

    // 3. Database purge in a transaction
    await sequelize.transaction(async (t) => {
        if (sectionIds.length > 0) {
            const lessonsInSections = await lessons.findAll({ where: { sectionId: { [Op.in]: sectionIds } }, transaction: t });
            const lessonIds = lessonsInSections.map(l => l.id);
            if (lessonIds.length > 0) {
                await LessonProgress.destroy({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });
                const qaposts = await db.QaPost.findAll({ where: { lessonId: { [Op.in]: lessonIds } }, transaction: t });
                const qapostIds = qaposts.map((q) => q.id);
                if (qapostIds.length > 0) {
                    await db.QaReply.destroy({ where: { postId: { [Op.in]: qapostIds } }, transaction: t });
                    await db.QaPost.destroy({ where: { id: { [Op.in]: qapostIds } }, transaction: t });
                }
                await lessons.destroy({ where: { id: { [Op.in]: lessonIds } }, transaction: t });
            }
            await sections.destroy({ where: { id: { [Op.in]: sectionIds } }, transaction: t });
        }

        const quizzes = await db.Quiz.findAll({ where: { courseId: id }, transaction: t });
        const quizIds = quizzes.map((q) => q.id);
        if (quizIds.length > 0) {
            await db.QuizQuestion.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
            await db.QuizAttempt.destroy({ where: { quizId: { [Op.in]: quizIds } }, transaction: t });
            await db.Quiz.destroy({ where: { id: { [Op.in]: quizIds } }, transaction: t });
        }

        await db.course_categories.destroy({ where: { courseId: id }, transaction: t });
        await enrollments.destroy({ where: { courseId: id }, transaction: t });
        await db.course_progress.destroy({ where: { courseId: id }, transaction: t });
        await payments.destroy({ where: { courseId: id }, transaction: t });
        await db.Review.destroy({ where: { courseId: id }, transaction: t });
        await db.Wishlist.destroy({ where: { courseId: id }, transaction: t });
        if (db.Certificate) await db.Certificate.destroy({ where: { courseId: id }, transaction: t });
        if (db.admin_notifications) await db.admin_notifications.destroy({ where: { courseId: id }, transaction: t });

        await course.destroy({ transaction: t });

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
                        console.error(`[Cleanup] Purge: Failed to delete asset:`, err.message);
                    }
                });
            });
        });
    });

    res.status(200).json({
        status: 'success',
        message: 'Course permanently purged and all files deleted successfully.'
    });
};

module.exports = {
    approveJob,
    rejectJob,
    requestChangeJob,
    getDashboardStats,
    getAdminUsers,
    getAdminUserById,
    toggleBlockUser,
    deleteUser,
    adminCreateUser,
    getAdminCourses,
    getAdminCourseById,
    approveCourse,
    rejectCourse,
    requestChangeCourse,
    getPendingCourses,
    approvePayout,
    rejectPayout,
    resetPayout,
    getPendingPayouts,
    getAdminPayments,
    getAdminPayouts,
    getAdminJobs,
    getAdminJobById,
    deleteJob,
    getAdminSettings,
    updateAdminSettings,
    refundPayment,
    approveInstructor,
    getWithdrawalSurveys,
    purgeCourse
};