const { Op } = require("sequelize");
const { Users, user_profiles, courses, enrollments, payments, course_progress, LessonProgress, Certificate, sections, lessons, QaPost, QaReply, TeacherPayout, sequelize } = require("../models");
const AppError = require("../utils/appError");
const cloudinary = require("../config/cloudinary");
const { uploadBufferImageToCloudinary } = require("../utils/uploadToCloudinary");

/**
 * Controller to retrieve all metrics, list tabs, and visual analytics for the Teacher Dashboard.
 * 
 * Flow details:
 * 1. Fetches all courses created by the authenticated teacher.
 * 2. Computes main statistic cards (Total unique students, course count, pending review count, payout revenue sum, average rating).
 * 3. Fetches counts of purchased courses and earne certidficates for the teacher (as a student).
 * 4. Compiles "My Courses" list (Tab 1) with individual course performance (lesson count, enrollments, individual course payout revenue).
 * 5. Generates dialect-safe double-bar chart dataset (Revenue vs. Enrollments) over the last 6 months.
 * 6. Generates donut chart dataset representing revenue share percentages per course.
 * 7. Compiles "Purchased Courses" list (Tab 2) detailing completion percentages and dynamic "Up Next" lesson titles.
 * 8. Compiles "Certificates" list (Tab 3) for credentials earned by this instructor.
 */
const getTeacherDashboard = async (req, res) => {
  // Get authenticated teacher user's ID
  const teacherId = req.user.id;

  // 1. Retrieve all courses owned/created by this teacher
  const teacherCourses = await courses.findAll({
    where: { teacherId }
  });

  // Extract the IDs of the teacher's courses to use in subsequent database aggregations
  const courseIds = teacherCourses.map(c => c.id);

  // Initialize statistics card variables with default fallbacks
  let totalStudentCount = 0;
  let totalCoursesCount = teacherCourses.filter(c => (c.status || "").toLowerCase() !== 'draft').length;
  let pendingCoursesCount = 0;
  let totalRevenue = 0.00;
  let avgRating = 0.00;

  // If this teacher has published courses, perform aggregation metrics
  if (courseIds.length > 0) {
    // Metric 1: Count of unique students enrolled across any of this teacher's courses
    totalStudentCount = await enrollments.count({
      where: { courseId: { [Op.in]: courseIds } },
      distinct: true,
      col: 'userId'
    });

    // Metric 2: Count courses currently pending administrative approval review
    pendingCoursesCount = teacherCourses.filter(c => c.status === 'pending review').length;

    // Metric 3: Sum the payout revenue allocated to the teacher (60% share) across approved transactions
    const revenueSum = await payments.sum('teacherPayout', {
      where: {
        courseId: { [Op.in]: courseIds },
        status: 'APPROVED'
      }
    });
    totalRevenue = revenueSum ? parseFloat(revenueSum) : 0.00;

    // Metric 4: Compute the average user rating — only divide by courses that have actual ratings (>0)
    // Courses in draft/rejected/pending review have 0 rating and should not dilute the average
    const ratingSum = teacherCourses.reduce((acc, c) => acc + parseFloat(c.avgRating || 0), 0);
    const ratedCoursesCount = teacherCourses.filter(c => parseFloat(c.avgRating || 0) > 0).length;
    avgRating = ratedCoursesCount > 0 ? parseFloat((ratingSum / ratedCoursesCount).toFixed(1)) : 0.00;
  }

  // Metric 5: Count of courses purchased by this instructor (when acting as a student)
  const totalPurchasedCount = await enrollments.count({
    where: { userId: teacherId }
  });

  // Metric 6: Count of certificates earned by this instructor
  const totalCertificatesCount = await Certificate.count({
    where: { userId: teacherId }
  });

  // --- TAB 1: My Courses (List of courses created by the teacher) ---
  const myCoursesList = [];
  const lessonCountsMap = {};
  const enrollmentCountsMap = {};
  const revenuesMap = {};

  if (courseIds.length > 0) {
    // 1. Fetch lesson counts grouped by section.id to avoid GROUP BY database restriction, then aggregate in memory
    const sectionLessonCounts = await sections.findAll({
      attributes: [
        'courseId',
        [courses.sequelize.fn('COUNT', courses.sequelize.col('lessons.id')), 'count']
      ],
      include: [{
        model: lessons,
        as: 'lessons',
        attributes: []
      }],
      where: { courseId: { [Op.in]: courseIds } },
      group: ['sections.id'],
      raw: true
    });
    sectionLessonCounts.forEach(row => {
      const cId = row.courseId;
      if (cId) {
        lessonCountsMap[cId] = (lessonCountsMap[cId] || 0) + parseInt(row.count || 0);
      }
    });

    // 2. Fetch student enrollment counts grouped by courseId
    const rawEnrollmentCounts = await enrollments.findAll({
      attributes: [
        'courseId',
        [courses.sequelize.fn('COUNT', courses.sequelize.col('id')), 'count']
      ],
      where: { courseId: { [Op.in]: courseIds } },
      group: ['courseId'],
      raw: true
    });
    rawEnrollmentCounts.forEach(row => {
      if (row.courseId) enrollmentCountsMap[row.courseId] = parseInt(row.count || 0);
    });

    // 3. Fetch course revenue sums grouped by courseId
    const rawRevenues = await payments.findAll({
      attributes: [
        'courseId',
        [courses.sequelize.fn('SUM', courses.sequelize.col('teacherPayout')), 'revenue']
      ],
      where: { courseId: { [Op.in]: courseIds }, status: 'APPROVED' },
      group: ['courseId'],
      raw: true
    });
    rawRevenues.forEach(row => {
      if (row.courseId) revenuesMap[row.courseId] = parseFloat(row.revenue || 0);
    });
  }

  for (const course of teacherCourses) {
    const lessonCount = lessonCountsMap[course.id] || 0;
    const studentCount = enrollmentCountsMap[course.id] || 0;
    const courseRevenue = revenuesMap[course.id] || 0.00;

    myCoursesList.push({
      id: course.id,
      title_en: course.title_en,
      thumbnailUrl: course.thumbnailUrl,
      status: course.status,
      rejected_reason: course.rejected_reason,
      studentCount,
      revenue: courseRevenue,
      avgRating: parseFloat(course.avgRating || 0),
      totalLessons: lessonCount
    });
  }

  // --- CHART DATA GENERATION ---

  // 1. Double Bar Chart: Monthly Revenue vs. Enrollments (Last 6 Months)
  const chartData = [];
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // Populate date boundaries for the last 6 months (starting from 5 months ago to today)
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setDate(1); // Set to 1st of month to avoid boundary overflows (e.g. Feb 30th)
    d.setMonth(d.getMonth() - i);

    const year = d.getFullYear();
    const month = d.getMonth();

    // Create timestamp boundary ranges for query filtering
    const startDate = new Date(year, month, 1, 0, 0, 0, 0);
    const endDate = new Date(year, month + 1, 0, 23, 59, 59, 999);

    chartData.push({
      label: `${monthNames[month]} ${year}`,
      startDate,
      endDate,
      revenue: 0,
      enrollments: 0
    });
  }

  // Query database to aggregate stats for each of the 6 months in the range
  if (courseIds.length > 0) {
    for (const data of chartData) {
      // Sum the payouts for this month
      const monthlyRevSum = await payments.sum('teacherPayout', {
        where: {
          courseId: { [Op.in]: courseIds },
          status: 'APPROVED',
          paid_at: {
            [Op.between]: [data.startDate, data.endDate]
          }
        }
      });
      data.revenue = monthlyRevSum ? parseFloat(monthlyRevSum) : 0.00;

      // Count new student enrollments for this month
      const monthlyEnrollCount = await enrollments.count({
        where: {
          courseId: { [Op.in]: courseIds },
          enrollmentAt: {
            [Op.between]: [data.startDate, data.endDate]
          }
        }
      });
      data.enrollments = monthlyEnrollCount;
    }
  }

  // Map the aggregated ranges to the format required for the double-bar chart UI
  const barChart = chartData.map(d => ({
    month: d.label,
    revenue: d.revenue,
    enrollments: d.enrollments
  }));

  // 2. Donut / Pie Chart: Course Revenue Share (%)
  // Calculates the revenue percentage share for each individual course against total earnings.
  // This maps directly to the Pie Chart in the updated mockup.
  const pieChart = myCoursesList.map(c => {
    const percentage = totalRevenue > 0 ? parseFloat(((c.revenue / totalRevenue) * 100).toFixed(1)) : 0.00;
    return {
      courseId: c.id,
      courseTitle: c.title_en,
      revenue: c.revenue,
      percentage
    };
  });

  // Keep donutChart for backward compatibility/flexibility
  const donutChart = pieChart;

  // --- TAB 2: Purchased Courses (Courses enrolled as a student) ---
  const studentEnrollments = await enrollments.findAll({
    where: { userId: teacherId },
    include: [{
      model: courses,
      as: 'course',
      attributes: ['id', 'title_en', 'thumbnailUrl']
    }]
  });

  const purchasedList = [];
  const purchasedCourseIds = studentEnrollments.map(e => e.courseId).filter(Boolean);

  const progressMap = {};
  const sectionsMap = {};
  const completedLessonIds = new Set();

  if (purchasedCourseIds.length > 0) {
    // 1. Batch fetch course progress
    const allProgress = await course_progress.findAll({
      where: { userId: teacherId, courseId: { [Op.in]: purchasedCourseIds } }
    });
    allProgress.forEach(p => {
      progressMap[p.courseId] = p;
    });

    // 2. Batch fetch sections and lessons
    const allSections = await sections.findAll({
      where: { courseId: { [Op.in]: purchasedCourseIds } },
      order: [['position', 'ASC'], [{ model: lessons, as: 'lessons' }, 'position', 'ASC']],
      include: [{
        model: lessons,
        as: 'lessons',
        attributes: ['id', 'title']
      }]
    });
    allSections.forEach(s => {
      if (!sectionsMap[s.courseId]) sectionsMap[s.courseId] = [];
      sectionsMap[s.courseId].push(s);
    });

    // 3. Batch fetch completed lesson progress
    const allLessonsList = [];
    allSections.forEach(s => {
      if (s.lessons) allLessonsList.push(...s.lessons);
    });
    const allLessonIds = allLessonsList.map(l => l.id);

    if (allLessonIds.length > 0) {
      const allCompletedProgress = await LessonProgress.findAll({
        where: {
          userId: teacherId,
          lessonId: { [Op.in]: allLessonIds },
          is_complete: true
        },
        attributes: ['lessonId']
      });
      allCompletedProgress.forEach(lp => {
        completedLessonIds.add(lp.lessonId);
      });
    }
  }

  for (const enrollment of studentEnrollments) {
    const course = enrollment.course;
    if (!course) continue;

    // Retrieve progress record percentage completion
    const progress = progressMap[course.id];
    const percentage = progress ? Math.round(parseFloat(progress.percentage || 0)) : 0;

    // Resolve "Up Next" lesson title in strict curriculum order
    const courseSections = sectionsMap[course.id] || [];

    // Flatten all curriculum lessons into an ordered array
    const allLessons = [];
    for (const s of courseSections) {
      if (s.lessons) {
        allLessons.push(...s.lessons);
      }
    }

    let upNextText = 'Completed';
    if (allLessons.length > 0) {
      // Find the first uncompleted lesson in the chronological sequence
      const upNextLesson = allLessons.find(l => !completedLessonIds.has(l.id));
      if (upNextLesson) {
        upNextText = `Up next: ${upNextLesson.title}`;
      }
    }

    purchasedList.push({
      id: course.id,
      title_en: course.title_en,
      thumbnailUrl: course.thumbnailUrl,
      percentage,
      upNext: upNextText
    });
  }

  // --- TAB 3: Certificates (Earned credentials list) ---
  const certificatesList = await Certificate.findAll({
    where: { userId: teacherId },
    include: [{
      model: courses,
      as: 'course',
      attributes: ['id', 'title_en', 'thumbnailUrl']
    }],
    order: [['issued_at', 'DESC']]
  });

  // Respond with the computed statistical models, charts datasets, and tabs arrays
  res.status(200).json({
    status: 'success',
    message: 'Teacher dashboard data retrieved successfully',
    data: {
      stats: {
        totalStudents: totalStudentCount,
        totalCourses: totalCoursesCount,
        pendingCourses: pendingCoursesCount,
        totalRevenue,
        avgRating,
        totalPurchased: totalPurchasedCount,
        totalCertificate: totalCertificatesCount
      },
      charts: {
        barChart,
        donutChart,
        pieChart
      },
      myCourses: myCoursesList,
      purchased: purchasedList,
      certificates: certificatesList
    }
  });
};

/**
 * Controller to retrieve all students enrolled in the teacher's courses.
 * Each enrollment is returned as a separate row, showing student details, course title,
 * progress score (formatted as X/100), enrollment date, and active status.
 */
const getTeacherStudents = async (req, res) => {
  // Get authenticated teacher user's ID
  const teacherId = req.user.id;

  // 1. Retrieve all courses owned/created by this teacher
  const teacherCourses = await courses.findAll({
    where: { teacherId },
    attributes: ['id']
  });

  // Extract the course IDs
  const courseIds = teacherCourses.map(c => c.id);

  // If the teacher has no courses, return an empty list immediately
  if (courseIds.length === 0) {
    return res.status(200).json({
      status: 'success',
      message: 'Student list retrieved successfully',
      data: []
    });
  }

  // 2. Fetch all student enrollment records for the teacher's courses
  const enrollmentsList = await enrollments.findAll({
    where: {
      courseId: { [Op.in]: courseIds }
    },
    include: [
      {
        model: Users,
        as: 'user',
        attributes: ['id', 'fullName', 'email'],
        include: [
          {
            model: user_profiles,
            as: 'userProfile',
            attributes: ['profileUrl']
          }
        ]
      },
      {
        model: courses,
        as: 'course',
        attributes: ['id', 'title_en']
      }
    ],
    order: [['enrollmentAt', 'DESC']]
  });

  // 3. Pre-fetch all progress records for these courses to optimize lookups
  const progressRecords = await course_progress.findAll({
    where: {
      courseId: { [Op.in]: courseIds }
    },
    attributes: ['userId', 'courseId', 'percentage']
  });

  // Map progress records by a compound key "userId_courseId" for O(1) matching speed
  const progressMap = new Map();
  for (const progress of progressRecords) {
    progressMap.set(`${progress.userId}_${progress.courseId}`, progress);
  }

  // 4. Format each enrollment record into the student list row schema
  const students = enrollmentsList.map(enrollment => {
    const studentUser = enrollment.user || {};
    const courseInfo = enrollment.course || {};
    const profile = studentUser.userProfile || {};

    // Get the progress percent for this student and course
    const progressKey = `${enrollment.userId}_${enrollment.courseId}`;
    const progress = progressMap.get(progressKey);
    const progressPercent = progress ? Math.round(parseFloat(progress.percentage || 0)) : 0;

    // Determine status (Active if progress is 5% or higher, Inactive otherwise to match mockup)
    const status = progressPercent >= 5 ? 'Active' : 'Inactive';

    return {
      id: enrollment.id,
      studentName: studentUser.fullName || 'Anonymous',
      studentEmail: studentUser.email || '',
      profileUrl: profile.profileUrl || null,
      courseTitle: courseInfo.title_en || '',
      score: `${progressPercent}/100`,
      enrolledAt: enrollment.enrollmentAt || enrollment.createdAt,
      status
    };
  });

  // 5. Send successfully structured response to frontend
  res.status(200).json({
    status: 'success',
    message: 'Student list retrieved successfully',
    data: students
  });
};

/**
 * Controller to retrieve all Q&A posts/questions related to the teacher's courses.
 * Supports status filtering: 'all' or 'unanswered' (where is_answered = false).
 */
const getTeacherQuestions = async (req, res) => {
  // Get authenticated teacher user's ID
  const teacherId = req.user.id;
  // Get status filter from query (e.g. ?status=unanswered)
  const { status } = req.query;

  // 1. Retrieve all courses owned/created by this teacher
  const teacherCourses = await courses.findAll({
    where: { teacherId },
    attributes: ['id']
  });

  // Extract the course IDs
  const courseIds = teacherCourses.map(c => c.id);

  // If the teacher has no courses, return an empty array immediately
  if (courseIds.length === 0) {
    return res.status(200).json({
      status: 'success',
      message: 'Questions retrieved successfully',
      data: []
    });
  }

  // 2. Build where filter for unanswered vs all questions
  const whereClause = {};
  if (status === 'unanswered') {
    whereClause.is_answered = false;
  }

  // 3. Query all QaPosts that belong to the teacher's courses via nested associations
  const qaPosts = await QaPost.findAll({
    where: whereClause,
    include: [
      {
        model: Users,
        as: 'user',
        attributes: ['id', 'fullName', 'email'],
        include: [
          {
            model: user_profiles,
            as: 'userProfile',
            attributes: ['profileUrl']
          }
        ]
      },
      {
        model: lessons,
        as: 'lesson',
        attributes: ['id', 'title'],
        required: true,
        include: [
          {
            model: sections,
            as: 'section',
            attributes: ['id', 'title'],
            required: true,
            include: [
              {
                model: courses,
                as: 'course',
                where: { id: { [Op.in]: courseIds } },
                required: true,
                attributes: ['id', 'title_en']
              }
            ]
          }
        ]
      },
      {
        model: QaReply,
        as: 'replies',
        attributes: ['id', 'postId', 'body', 'userId', 'createdAt'],
        include: [
          {
            model: Users,
            as: 'user',
            attributes: ['id', 'fullName', 'role'],
            include: [
              {
                model: user_profiles,
                as: 'userProfile',
                attributes: ['profileUrl']
              }
            ]
          }
        ]
      }
    ],
    order: [['createdAt', 'DESC']]
  });

  // 4. Format the database results into the schema expected by the frontend
  const formattedQuestions = qaPosts.map(post => {
    const studentUser = post.user || {};
    const profile = studentUser.userProfile || {};
    const lessonInfo = post.lesson || {};
    const sectionInfo = lessonInfo.section || {};
    const courseInfo = sectionInfo.course || {};

    return {
      id: post.id,
      body: post.body,
      is_answered: post.is_answered,
      createdAt: post.createdAt,
      repliesCount: post.replies ? post.replies.length : 0,
      replies: (post.replies || []).map(r => ({
        id: r.id,
        postId: r.postId,
        body: r.body,
        createdAt: r.createdAt,
        user: {
          id: r.user?.id,
          fullName: r.user?.fullName || 'Anonymous',
          role: r.user?.role || 'student',
          profileUrl: r.user?.userProfile?.profileUrl || null
        }
      })),
      student: {
        id: studentUser.id,
        fullName: studentUser.fullName || 'Anonymous',
        email: studentUser.email || '',
        profileUrl: profile.profileUrl || null
      },
      course: {
        id: courseInfo.id,
        title_en: courseInfo.title_en || ''
      },
      lesson: {
        id: lessonInfo.id,
        title: lessonInfo.title || ''
      }
    };
  });

  // 5. Respond with the formatted questions list
  res.status(200).json({
    status: 'success',
    message: 'Questions retrieved successfully',
    data: formattedQuestions
  });
};

/**
 * Controller to fetch a specific Q&A post's thread details including all replies.
 * Validates ownership before returning details to protect student privacy.
 */
const getQuestionThread = async (req, res) => {
  // Get authenticated teacher user's ID
  const teacherId = req.user.id;
  // Get postId parameter from route
  const { postId } = req.params;

  // 1. Fetch the details of the requested QaPost
  const post = await QaPost.findOne({
    where: { id: postId },
    include: [
      {
        model: Users,
        as: 'user',
        attributes: ['id', 'fullName', 'email'],
        include: [
          {
            model: user_profiles,
            as: 'userProfile',
            attributes: ['profileUrl']
          }
        ]
      },
      {
        model: lessons,
        as: 'lesson',
        attributes: ['id', 'title'],
        include: [
          {
            model: sections,
            as: 'section',
            attributes: ['id', 'title'],
            include: [
              {
                model: courses,
                as: 'course',
                attributes: ['id', 'title_en', 'teacherId']
              }
            ]
          }
        ]
      }
    ]
  });

  // If the post does not exist, throw a 404 error
  if (!post) {
    throw new AppError('Question not found!', 404);
  }

  // 2. Validate that the course associated with this question belongs to this teacher
  const course = post.lesson?.section?.course;
  if (!course || course.teacherId !== teacherId) {
    throw new AppError('Access denied: this question does not belong to your course.', 403);
  }

  // 3. Fetch all replies associated with this post in chronological order
  const replies = await QaReply.findAll({
    where: { postId },
    include: [
      {
        model: Users,
        as: 'user',
        attributes: ['id', 'fullName', 'role'],
        include: [
          {
            model: user_profiles,
            as: 'userProfile',
            attributes: ['profileUrl']
          }
        ]
      }
    ],
    order: [['createdAt', 'ASC']]
  });

  // 4. Send successfully structured thread response to the client
  res.status(200).json({
    status: 'success',
    message: 'Question thread retrieved successfully',
    data: {
      post: {
        id: post.id,
        body: post.body,
        is_answered: post.is_answered,
        createdAt: post.createdAt,
        student: {
          id: post.user?.id,
          fullName: post.user?.fullName,
          email: post.user?.email,
          profileUrl: post.user?.userProfile?.profileUrl || null
        },
        course: {
          id: course.id,
          title_en: course.title_en
        },
        lesson: {
          id: post.lesson?.id,
          title: post.lesson?.title
        }
      },
      replies: replies.map(r => ({
        id: r.id,
        body: r.body,
        createdAt: r.createdAt,
        user: {
          id: r.user?.id,
          fullName: r.user?.fullName,
          role: r.user?.role,
          profileUrl: r.user?.userProfile?.profileUrl || null
        }
      }))
    }
  });
};

/**
 * Controller for a teacher to reply to a student Q&A post.
 * Creates the reply record and automatically flags the post as answered.
 */
const replyToQuestion = async (req, res) => {
  // Get authenticated teacher user's ID
  const teacherId = req.user.id;
  // Get route parameters and request body values
  const { postId } = req.params;
  const { body } = req.body;

  // Validate that the reply body is not empty
  if (!body) {
    throw new AppError('Reply body is required!', 400);
  }

  // 1. Find the target QaPost details
  const post = await QaPost.findOne({
    where: { id: postId },
    include: [
      {
        model: lessons,
        as: 'lesson',
        include: [
          {
            model: sections,
            as: 'section',
            include: [
              {
                model: courses,
                as: 'course',
                attributes: ['id', 'teacherId']
              }
            ]
          }
        ]
      }
    ]
  });

  // If the post does not exist, throw a 404 error
  if (!post) {
    throw new AppError('Question not found!', 404);
  }

  // 2. Validate that the course belongs to this teacher
  const course = post.lesson?.section?.course;
  if (!course || course.teacherId !== teacherId) {
    throw new AppError('Access denied: this question does not belong to your course.', 403);
  }

  // 3. Create the new QaReply database record
  const reply = await QaReply.create({
    body,
    postId,
    userId: teacherId
  });

  // 4. Mark the parent QaPost as answered
  await post.update({ is_answered: true });

  // Create and send real-time system notification if the replier is not the student
  if (post.userId !== teacherId) {
    try {
      const { admin_notifications } = require("../models");
      const replier = await Users.findByPk(teacherId);
      const notification = await admin_notifications.create({
        title: "New Q&A Reply",
        message: `${replier?.fullName || "Instructor"} replied to your question on ${post.lesson?.title || 'Lesson'}.`,
        is_read: false,
        userId: teacherId,
        courseId: course?.id || null,
        recipientId: post.userId
      });

      const populatedNotification = await admin_notifications.findOne({
        where: { id: notification.id },
        include: [
          {
            model: Users,
            as: "user",
            attributes: { exclude: ["password"] }
          },
          {
            model: courses,
            as: "course",
            attributes: ["id", "title_en", "price", "teacherId"]
          }
        ]
      });

      const { sendUserNotification } = require("../utils/socket");
      sendUserNotification(post.userId, populatedNotification);
    } catch (notifErr) {
      console.error("Failed to create/send student notification for Q&A reply:", notifErr.message);
    }
  }

  // Send email notification to student (Q&A creator)
  const student = await Users.findByPk(post.userId);
  if (student && student.email) {
    try {
      const sendEmail = require('../utils/sendEmail');
      await sendEmail(
        student.email,
        `PlovDev - New Reply to Your Question on ${post.lesson?.title || 'Lesson'}`,
        `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
          <h2 style="color: #00bcd4;">New Q&A Reply on PlovDev</h2>
          <p>Hi <strong>${student.fullName}</strong>,</p>
          <p>Your instructor has replied to your question on the lesson: <strong>${post.lesson?.title || 'Lesson'}</strong>.</p>
          
          <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #00bcd4; margin: 15px 0;">
            <p style="margin: 0; color: #555; font-style: italic;">"${post.body}"</p>
          </div>
          
          <p><strong>Instructor's Response:</strong></p>
          <div style="background-color: #f1f8e9; padding: 15px; border-left: 4px solid #4caf50; margin: 15px 0;">
            <p style="margin: 0; color: #333;">${body}</p>
          </div>
          
          <p style="margin-top: 20px; font-size: 13px; color: #888;">Log in to PlovDev to view the full discussion thread.</p>
        </div>
        `
      );
    } catch (emailErr) {
      console.error('Failed to send Q&A reply email notification to student:', emailErr.message);
    }
  }

  // 5. Fetch full reply details with user details for client-side state synchronization
  const replyDetails = await QaReply.findOne({
    where: { id: reply.id },
    include: [
      {
        model: Users,
        as: 'user',
        attributes: ['id', 'fullName', 'role'],
        include: [
          {
            model: user_profiles,
            as: 'userProfile',
            attributes: ['profileUrl']
          }
        ]
      }
    ]
  });

  const formattedReply = {
    id: replyDetails.id,
    postId: replyDetails.postId,
    body: replyDetails.body,
    createdAt: replyDetails.createdAt,
    user: {
      id: replyDetails.user?.id,
      fullName: replyDetails.user?.fullName,
      role: replyDetails.user?.role,
      profileUrl: replyDetails.user?.userProfile?.profileUrl || null
    }
  };

  // 6. Emit new reply socket event
  if (req.io) {
    req.io.to(`thread-${postId}`).emit('new-reply', formattedReply);
  }

  // 7. Return the newly created reply object to the client
  res.status(201).json({
    status: 'success',
    message: 'Reply posted successfully',
    data: formattedReply
  });
};

/**
 * Controller to retrieve financial statistics, payouts transaction history, and course earnings
 * specifically for the authenticated teacher's profile view.
 */
const getTeacherPayouts = async (req, res) => {
  const teacherId = req.user.id;

  // 1. Get all courses owned by this teacher
  const teacherCourses = await courses.findAll({
    where: { teacherId },
    attributes: ['id']
  });
  const teacherCourseIds = teacherCourses.map(c => c.id);

  // 2. Calculate Lifetime Earnings (all money earned from start, i.e., sum of teacherPayout of approved course sales)
  let lifetimeEarnings = 0.00;
  if (teacherCourseIds.length > 0) {
    const totalEarnedSum = await payments.sum('teacherPayout', {
      where: {
        courseId: { [Op.in]: teacherCourseIds },
        status: 'APPROVED'
      }
    });
    lifetimeEarnings = totalEarnedSum ? parseFloat(totalEarnedSum) : 0.00;
  }

  // 3. Calculate Lifetime Approved/Paid Payouts
  const approvedSum = await TeacherPayout.sum('netPayout', {
    where: {
      teacherId,
      status: { [Op.in]: ['APPROVED', 'Paid'] }
    }
  });
  const lifetimeApproved = approvedSum ? parseFloat(approvedSum) : 0.00;

  // 4. Next Expected Payout = real unpaid balance (lifetimeEarnings - already approved/paid)
  // This ensures the teacher always sees the full amount they are owed, even if
  // the cron-generated payout record was created before some new sales came in.
  const nextExpectedPayout = Math.max(0, lifetimeEarnings - lifetimeApproved);

  // 5. Available to Withdraw = same as Next Expected Payout (the full unpaid balance).
  // Resets to 0 only when admin approves a payout.
  const availableToWithdraw = nextExpectedPayout;

  // 6. Keep the existing PENDING TeacherPayout record in sync with the real unpaid balance
  // or create a new PENDING record automatically if one does not exist.
  if (nextExpectedPayout > 0) {
    const pendingPayout = await TeacherPayout.findOne({
      where: {
        teacherId,
        status: { [Op.in]: ['PENDING', 'Processing'] }
      },
      order: [['createdAt', 'DESC']]
    });
    if (pendingPayout) {
      if (parseFloat(pendingPayout.netPayout) !== nextExpectedPayout) {
        await pendingPayout.update({ netPayout: nextExpectedPayout });
      }
    } else {
      const profile = await user_profiles.findOne({ where: { userId: teacherId } });
      await TeacherPayout.create({
        periodMonth: new Date(),
        totalEarned: nextExpectedPayout,
        commissionDeducted: 0.00,
        netPayout: nextExpectedPayout,
        status: 'PENDING',
        payment_method: profile?.payoutAccount || 'ABA',
        teacherId
      });
    }
  } else {
    // Self-healing: if unpaid balance is zero, destroy any remaining pending or processing payouts
    await TeacherPayout.destroy({
      where: {
        teacherId,
        status: { [Op.in]: ['PENDING', 'Processing'] }
      }
    });
  }

  // Helper utility to format single date
  const formatDate = (dateVal) => {
    if (!dateVal) return "";
    const d = new Date(dateVal);
    const monthNames = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];
    return `${monthNames[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  };

  // Helper utility to format billing period string based on start and end dates
  const formatBillingPeriodRange = (startDate, endDate, isPending) => {
    const startStr = formatDate(startDate);
    if (isPending) {
      return `${startStr} - Present`;
    }
    const endStr = formatDate(endDate);
    return `${startStr} - ${endStr}`;
  };

  // 3. Retrieve all payout history records for the teacher in chronological order
  const payoutHistoryList = await TeacherPayout.findAll({
    where: { teacherId },
    order: [['createdAt', 'ASC']]
  });

  // Retrieve teacher profile/user to establish teacher registration date
  const teacherUser = await Users.findByPk(teacherId);
  const teacherProfile = await user_profiles.findOne({ where: { userId: teacherId } });
  
  // Start date should be the date the user registered as a teacher (teacherProfile.createdAt)
  const accountCreatedDate = teacherProfile?.createdAt || teacherUser?.createdAt || new Date();
  const teacherBank = teacherProfile?.payoutAccount || 'ABA';

  let lastApprovedPaidAt = accountCreatedDate;

  const mappedPayouts = [];
  for (const p of payoutHistoryList) {
    const isApproved = p.status === 'APPROVED' || p.status === 'Paid';
    const isPending = p.status === 'PENDING' || p.status === 'Processing';

    // Start date is the day after the last approved payout's transfer date, or accountCreatedDate if first
    const periodStartDate = new Date(lastApprovedPaidAt);
    if (lastApprovedPaidAt !== accountCreatedDate) {
      periodStartDate.setDate(periodStartDate.getDate() + 1);
    }

    // End date is paidAt/createdAt for approved payouts, or null/present for pending payouts
    const periodEndDate = isPending ? null : (p.paidAt || p.createdAt);

    const billingPeriodStr = formatBillingPeriodRange(periodStartDate, periodEndDate, isPending);

    // Update lastApprovedPaidAt if this payout is approved
    if (isApproved) {
      lastApprovedPaidAt = p.paidAt || p.createdAt;
    }

    const rawMethod = p.payment_method;
    const finalMethod = (!rawMethod || rawMethod.toLowerCase() === 'cc') ? teacherBank : rawMethod;

    mappedPayouts.push({
      id: p.id,
      date: p.paidAt || p.createdAt,
      billingPeriod: billingPeriodStr,
      amount: parseFloat(p.netPayout || 0.00),
      paymentMethod: finalMethod,
      bankName: finalMethod,
      status: p.status || 'Processing',
      receiptUrl: p.receipt_url || null,
      createdAt: p.createdAt
    });
  }

  // Sort mapped payouts by createdAt DESC for the history list
  const payoutHistory = mappedPayouts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // 4. Retrieve list of the teacher's published courses with enrollment counts, ratings, and course payouts
  const publishedCourses = await courses.findAll({
    where: { teacherId, status: 'published' }
  });

  const courseIds = publishedCourses.map(c => c.id);
  const lessonCounts = {};
  const enrollmentCounts = {};
  const courseRevenues = {};

  if (courseIds.length > 0) {
    // 1. Batch fetch lesson counts grouped by section to avoid query-in-loop
    const sectionLessonCounts = await sections.findAll({
      attributes: [
        'courseId',
        [sequelize.fn('COUNT', sequelize.col('lessons.id')), 'count']
      ],
      include: [{
        model: lessons,
        as: 'lessons',
        attributes: []
      }],
      where: { courseId: { [Op.in]: courseIds } },
      group: ['sections.id'],
      raw: true
    });
    sectionLessonCounts.forEach(row => {
      const cId = row.courseId;
      if (cId) {
        lessonCounts[cId] = (lessonCounts[cId] || 0) + parseInt(row.count || 0);
      }
    });

    // 2. Batch fetch student enrollment counts grouped by courseId
    const rawEnrollmentCounts = await enrollments.findAll({
      attributes: [
        'courseId',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: { courseId: { [Op.in]: courseIds } },
      group: ['courseId'],
      raw: true
    });
    rawEnrollmentCounts.forEach(row => {
      if (row.courseId) enrollmentCounts[row.courseId] = parseInt(row.count || 0);
    });

    // 3. Batch fetch course revenue sums grouped by courseId
    const rawRevenues = await payments.findAll({
      attributes: [
        'courseId',
        [sequelize.fn('SUM', sequelize.col('teacherPayout')), 'revenue']
      ],
      where: { courseId: { [Op.in]: courseIds }, status: 'APPROVED' },
      group: ['courseId'],
      raw: true
    });
    rawRevenues.forEach(row => {
      if (row.courseId) courseRevenues[row.courseId] = parseFloat(row.revenue || 0);
    });
  }

  const coursesList = [];
  for (const course of publishedCourses) {
    const lessonCount = lessonCounts[course.id] || 0;
    const studentCount = enrollmentCounts[course.id] || 0;
    const courseRevenue = courseRevenues[course.id] || 0.00;

    coursesList.push({
      id: course.id,
      title_en: course.title_en,
      thumbnailUrl: course.thumbnailUrl,
      status: course.status,
      studentCount,
      revenue: courseRevenue,
      avgRating: parseFloat(course.avgRating || 0),
      totalLessons: lessonCount
    });
  }

  // 5. Send formatted payload response back to the teacher panel
  res.status(200).json({
    status: 'success',
    message: 'Teacher payouts list and summary retrieved successfully',
    data: {
      stats: {
        lifetimeEarnings,
        nextExpectedPayout,
        availableToWithdraw
      },
      payoutHistory,
      courses: coursesList
    }
  });
};

/**
 * Controller to update the teacher's payouts bank details and KHQR scan image.
 * Updates bank name (payoutAccount), account name, account number, and upload to Cloudinary.
 */
const updatePayoutDetails = async (req, res) => {
  // Get authenticated teacher's ID
  const userId = req.user.id;
  // Destructure parameters from request body
  const { bankName, accountName, accountNumber } = req.body;

  // Validate required fields
  if (!bankName || !accountName || !accountNumber) {
    throw new AppError('Bank name, account name, and account number are required!', 400);
  }

  // Find or create profile record in user_profiles
  let profile = await user_profiles.findOne({ where: { userId } });
  if (!profile) {
    profile = await user_profiles.create({
      userId,
      commissionRate: 0.40
    });
  }

  // Initialize Cloudinary values from profile
  let khqrUrl = profile.khqr_url;
  let khqrPublicId = profile.khqr_publicId;

  // If a file scan is uploaded, replace the old KHQR image
  if (req.file) {
    if (profile.khqr_publicId) {
      await cloudinary.uploader.destroy(profile.khqr_publicId);
    }
    const result = await uploadBufferImageToCloudinary(req.file.buffer, {
      folder: "plovdev/khqrs",
      resource_type: "image",
      format: "webp"
    });
    khqrUrl = result.secure_url;
    khqrPublicId = result.public_id;
  }

  // Update profile record with bank name, account details, KHQR URL, and auto-verify instructor role
  await profile.update({
    payoutAccount: bankName,
    accountName,
    accountNumber,
    khqr_url: khqrUrl,
    khqr_publicId: khqrPublicId,
    is_verified: true
  });

  // Create Admin Notification
  try {
    const { admin_notifications, Users } = require("../models");
    const user = await Users.findByPk(userId);
    const adminNotification = await admin_notifications.create({
      title: "Payout Details Updated",
      message: `${user?.fullName || "An instructor"} has updated their payout details.`,
      is_read: false,
      userId: userId,
      courseId: null
    });

    // Populated emit payload
    const populatedNotification = await admin_notifications.findOne({
      where: { id: adminNotification.id },
      include: [
        {
          model: Users,
          as: "user",
          attributes: { exclude: ["password"] }
        }
      ]
    });
    const { sendAdminNotification } = require("../utils/socket");
    sendAdminNotification(populatedNotification);
  } catch (notifErr) {
    console.error("Failed to create/send admin notification for instructor application:", notifErr.message);
  }

  // Return success response to the client
  res.status(200).json({
    status: 'success',
    message: 'Payment details updated successfully',
    data: {
      bankName: profile.payoutAccount,
      accountName: profile.accountName,
      accountNumber: profile.accountNumber,
      khqrUrl: profile.khqr_url
    }
  });
};

/**
 * Controller to fetch the teacher's own profile detail layout data,
 * including name, avatar, bio, instructor signup date, and aggregate course metrics
 * (total student enrollment, course counts, issued student certificates, and average rating).
 */
const getTeacherProfile = async (req, res) => {
  const teacherId = req.user.id;

  // 1. Fetch user and user profile details
  const user = await Users.findByPk(teacherId, {
    attributes: ['id', 'fullName', 'email', 'createdAt']
  });

  if (!user) {
    throw new AppError('User not found!', 404);
  }

  let profile = await user_profiles.findOne({
    where: { userId: teacherId }
  });

  if (!profile) {
    // If no profile exists, create one with default values
    profile = await user_profiles.create({
      userId: teacherId,
      commissionRate: 0.40
    });
  }

  // 2. Fetch the teacher's courses
  const teacherCourses = await courses.findAll({
    where: { teacherId }
  });
  const courseIds = teacherCourses.map(c => c.id);

  // Initialize aggregates
  let totalStudents = 0;
  let totalCourses = teacherCourses.filter(c => (c.status || "").toLowerCase() !== 'draft').length;
  let totalCertificates = 0;
  let avgRating = 0.00;

  if (courseIds.length > 0) {
    // A. Count unique students enrolled in any of the teacher's courses
    totalStudents = await enrollments.count({
      where: { courseId: { [Op.in]: courseIds } },
      distinct: true,
      col: 'userId'
    });

    // B. Count certificates issued to students for the teacher's courses
    totalCertificates = await Certificate.count({
      where: { courseId: { [Op.in]: courseIds } }
    });

    // C. Calculate average rating across all courses
    const ratingSum = teacherCourses.reduce((acc, c) => acc + parseFloat(c.avgRating || 0), 0);
    const ratedCoursesCount = teacherCourses.filter(c => parseFloat(c.avgRating || 0) > 0).length;
    avgRating = ratedCoursesCount > 0 ? parseFloat((ratingSum / ratedCoursesCount).toFixed(1)) : 0.00;
  }

  // Helper to format the signup date (e.g. "Apr 2026")
  const formatInstructorSince = (dateVal) => {
    if (!dateVal) return "";
    const d = new Date(dateVal);
    const monthsShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${monthsShort[d.getMonth()]} ${d.getFullYear()}`;
  };

  res.status(200).json({
    status: 'success',
    message: 'Teacher profile retrieved successfully',
    data: {
      teacher: {
        id: user.id,
        fullName: user.fullName || 'Anonymous',
        email: user.email || '',
        profileUrl: profile.profileUrl || null,
        bio: profile.bio || '',
        instructorSince: formatInstructorSince(profile.createdAt || user.createdAt)
      },
      stats: {
        totalStudents,
        totalCourses,
        totalCertificates,
        avgRating
      }
    }
  });
};

/**
 * Controller to delete a specific Q&A post/chat thread.
 * Deletes the thread and all associated replies.
 */
const deleteQuestionThread = async (req, res) => {
  const teacherId = req.user.id;
  const { postId } = req.params;

  // 1. Fetch the details of the requested QaPost
  const post = await QaPost.findOne({
    where: { id: postId },
    include: [
      {
        model: lessons,
        as: 'lesson',
        include: [
          {
            model: sections,
            as: 'section',
            include: [
              {
                model: courses,
                as: 'course',
                attributes: ['id', 'teacherId']
              }
            ]
          }
        ]
      }
    ]
  });

  // If the post does not exist, throw a 404 error
  if (!post) {
    throw new AppError('Question not found!', 404);
  }

  // 2. Validate that the course associated with this question belongs to this teacher
  const course = post.lesson?.section?.course;
  if (!course || course.teacherId !== teacherId) {
    throw new AppError('Access denied: this question does not belong to your course.', 403);
  }

  // 3. Delete all replies first
  await QaReply.destroy({ where: { postId } });

  // 4. Delete the QaPost itself
  await post.destroy();

  // Emit thread deletion event
  if (req.io) {
    req.io.to(`thread-${postId}`).emit('thread-deleted', { postId });
    if (post.lessonId) {
      req.io.to(`lesson-${post.lessonId}`).emit('post-deleted', { postId });
    }
  }

  // 5. Send success response
  res.status(200).json({
    status: 'success',
    message: 'Question and all associated replies deleted successfully.'
  });
};

module.exports = {
  getTeacherDashboard,
  getTeacherStudents,
  getTeacherQuestions,
  getQuestionThread,
  replyToQuestion,
  deleteQuestionThread,
  getTeacherPayouts,
  updatePayoutDetails,
  getTeacherProfile
};
