const { Op } = require("sequelize");
const { Users, courses, sections, lessons, categories, course_categories, sequelize, JobListing, Review, user_profiles, enrollments, QaPost, QaReply, Quiz, QuizQuestion } = require("../models");
const {
  uploadBufferImageToCloudinary,
} = require("../utils/uploadToCloudinary");
const jwt = require('jsonwebtoken');

const cloudinary = require("../config/cloudinary");

const createCourse = async (req, res) => {
  try {
    const teacherId = req.user.id;

    // Check for pending course limit (admins bypass this check)
    if (req.user?.role !== 'admin') {
      const maxPendingCourses = isNaN(parseInt(process.env.MAX_PENDING_COURSES)) ? 5 : parseInt(process.env.MAX_PENDING_COURSES);
      const pendingCoursesCount = await courses.count({
        where: { teacherId, status: "pending review" }
      });
      if (pendingCoursesCount >= maxPendingCourses) {
        return res.status(400).json({
          message: "You have reached the maximum limit of courses pending review. Please wait for the administrator to review your existing submissions before creating a new course."
        });
      }
    }


    const { title_en, description, price, original_price, what_you_learn , category_id, meta_title, meta_keywords, meta_description} =
      req.body;


    const parsedPrice = price ? parseFloat(price) : 0
    const parsedOriginalPrice = original_price ? parseFloat(original_price) : 0

    // VALIDATE PRICING
    if (parsedPrice < 0 || parsedOriginalPrice < 0) {
      return res.status(400).json({ message: "Price cannot be negative!" });
    }
    if (parsedOriginalPrice > 100 || parsedPrice > 100) {
      return res.status(400).json({ message: "Price cannot be more than 100!" });
    }
    if (parsedPrice > parsedOriginalPrice) {
      return res.status(400).json({ message: "Discounted price cannot be greater than the original price!" });
    }

    // VALIDATE REQUIRED FIELDS
    if (!title_en) {
      return res.status(400).json({ message: "Course title is required!" });
    }
    if (title_en.length > 80) {
      return res.status(400).json({ message: "Course title cannot exceed 80 characters!" });
    }
    if (description && description.length > 1500) {
      return res.status(400).json({ message: "Course description cannot exceed 1500 characters!" });
    }
    if (what_you_learn && what_you_learn.length > 600) {
      return res.status(400).json({ message: "What You Will Learn outcomes cannot exceed 600 characters!" });
    }

    // UPLOAD THUMBNAIL TO CLOUDINARY
    let thumbnailUrl = null;
    let thumbnailPublicId = null;

    if (req.file) {
      const result = await uploadBufferImageToCloudinary(req.file.buffer, {
        folder: "plovdev/thumbnails",
        resource_type: "image",
        format: "webp",
        transformation: [
          { width: 800, crop: "scale" },
          { quality: "auto" }
        ]
      });
      thumbnailUrl = result.secure_url;
      thumbnailPublicId = result.public_id;
    }

    // CREATE COURSE
    const course = await courses.create({
      title_en,
      description,
      what_you_learn: what_you_learn ,
      thumbnailUrl,
      thumbnailPublicId,
      price: parsedPrice,
      original_price: parsedOriginalPrice,
      status : "draft" ,
      teacherId,
      meta_title: meta_title || null,
      meta_keywords: meta_keywords || null,
      meta_description: meta_description || null,
    });

     if (category_id) {
      await course_categories.create({
        courseId: course.id,
        categoryId: parseInt(category_id)
      })
    }

    // FETCH CREATED COURSE WITH TEACHER DATA
    const courseWithTeacher = await courses.findOne({
      where: {id : course.id },
      include: [
        {
          model: Users,
          as: "teacher",
          attributes: ["id", "fullName", "userName"],
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        }
      ],
    });

    res.status(201).json({
      message: "Course created successfully!",
      course: courseWithTeacher,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

/**
 * Controller to update an existing course's metadata, thumbnail, pricing, and category.
 * If price values are not passed in the request body, they fall back to the course's current price.
 */
const updateCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const teacherId = req.user.id;

    // FIND COURSE
    const course = await courses.findOne({
      where: req.user.role === 'admin'
        ? { id: courseId }
        : { id: courseId, teacherId }
    });

    if (!course) {
      return res.status(404).json({ message: "Course not found!" });
    }

    // Block update of published courses for non-admin owners
    if (req.user.role !== 'admin' && course.status === 'published') {
      return res.status(403).json({ message: "Published courses cannot be updated by the instructor!" });
    }

    // Block update of plain rejected courses (but allow if it is a Change Request)
    if (req.user.role !== 'admin' && course.status === 'rejected') {
      const isChangeRequest = typeof course.rejected_reason === 'string' && course.rejected_reason.startsWith('Change Request:');
      if (!isChangeRequest) {
        return res.status(403).json({ message: "Rejected courses cannot be updated by the instructor!" });
      }
    }

    const { title_en, description, price, what_you_learn, original_price ,category_id, meta_title, meta_keywords, meta_description} =
      req.body;

    const parsedPrice = price !== undefined ? (price === '' ? 0.00 : parseFloat(price)) : course.price;
    const parsedOriginalPrice = original_price !== undefined ? (original_price === '' ? 0.00 : parseFloat(original_price)) : course.original_price;

    // VALIDATE PRICING
    if (parsedPrice < 0 || parsedOriginalPrice < 0) {
      return res.status(400).json({ message: "Price cannot be negative!" });
    }
    if (parsedOriginalPrice > 100 || parsedPrice > 100) {
      return res.status(400).json({ message: "Price cannot be more than 100!" });
    }
    if (parsedPrice > parsedOriginalPrice) {
      return res.status(400).json({ message: "Discounted price cannot be greater than the original price!" });
    }

    if (title_en && title_en.length > 80) {
      return res.status(400).json({ message: "Course title cannot exceed 80 characters!" });
    }
    if (description && description.length > 1500) {
      return res.status(400).json({ message: "Course description cannot exceed 1500 characters!" });
    }
    if (what_you_learn && what_you_learn.length > 600) {
      return res.status(400).json({ message: "What You Will Learn outcomes cannot exceed 600 characters!" });
    }

    // HANDLE THUMBNAIL UPDATE
    let thumbnailUrl = course.thumbnailUrl;
    let thumbnailPublicId = course.thumbnailPublicId;

    if (req.file) {
      // DELETE OLD THUMBNAIL FROM CLOUDINARY
      if (course.thumbnailPublicId) {
        await cloudinary.uploader.destroy(course.thumbnailPublicId);
      }

      // UPLOAD NEW THUMBNAIL
      const result = await uploadBufferImageToCloudinary(req.file.buffer, {
        folder: "plovdev/thumbnails",
        resource_type: "image",
        format: "webp",
        transformation: [
          { width: 800, crop: "scale" },
          { quality: "auto" }
        ]
      });
      thumbnailUrl = result.secure_url;
      thumbnailPublicId = result.public_id;
    }

    // UPDATE COURSE
    await course.update({
      title_en: title_en ?? course.title_en,
      description: description ?? course.description,
      price: parsedPrice,
      original_price: parsedOriginalPrice,
      what_you_learn: what_you_learn ?? course.what_you_learn,
      thumbnailUrl,
      thumbnailPublicId,
      meta_title: meta_title !== undefined ? meta_title : course.meta_title,
      meta_keywords: meta_keywords !== undefined ? meta_keywords : course.meta_keywords,
      meta_description: meta_description !== undefined ? meta_description : course.meta_description,
    });

      if (category_id) {
        await course_categories.destroy({ where: { courseId: course.id } });
        await course_categories.create({
          courseId: course.id,
          categoryId: parseInt(category_id)
        });
      }

      const courseWithTeacher = await courses.findOne({
      where: {id : course.id },
      include: [
        {
          model: Users,
          as: "teacher",
          attributes: ["id", "fullName", "userName"],
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        }
      ],
    });

    res.json({
      message: "Course updated successfully!",
      course : courseWithTeacher,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// COURSE FOR STUDENTS
const viewCourse = async (req, res) => {
  try {
    const { page = 1, limit = 12, search, categoryId, sort } = req.query;
    const offset = (page - 1) * limit;

    // Build the dynamic where clause for search
    const whereClause = { status: 'published' };
    if (search) {
      whereClause[Op.or] = [
        { title_en: { [Op.iLike]: `%${search}%` } },
        { description: { [Op.iLike]: `%${search}%` } }
      ];
    }

    // Determine the sorting order
    let orderClause = [['createdAt', 'DESC']]; // default sorting
    if (sort === 'popular') {
      orderClause = [
        ['totalStudents', 'DESC'],
        ['avgRating', 'DESC']
      ];
    } else if (sort === 'new') {
      orderClause = [['createdAt', 'DESC']];
    }

    // Determine category model filter inclusion
    const categoryInclude = {
      model: categories,
      as: 'category',
      attributes: ['id', 'name', 'iconUrl'],
      through: { attributes: [] }
    };
    if (categoryId) {
      categoryInclude.where = { id: categoryId };
    }

    const { count, rows: allCourses } = await courses.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: parseInt(offset),
      distinct: true,  //  needed with include to get correct count
      order: orderClause,
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        categoryInclude,
        {
          model: sections,
          as: 'sections',
          attributes: ['id', 'title', 'position'],
          separate: true,  // ← reliable ordering
          order: [['position', 'ASC']],
          include: [{
            model: lessons,
            as: 'lessons',
            attributes: ['id', 'title', 'duration_secs', 'is_free_preview', 'position'],
            separate: true,
            order: [['position', 'ASC']]
          }]
        }
      ]
    });

    res.json({
      message: "Courses retrieved successfully!",
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit),
      courses: allCourses
    });

  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// GET LANDING PAGE SECTIONS AND STATS
const viewLandingPage = async (req, res) => {
  try {
    // 1. Get Top 4 Popular Courses (ordered by totalStudents desc, avgRating desc)
    const popularCourses = await courses.findAll({
      where: { status: 'published' },
      limit: 4,
      order: [
        ['totalStudents', 'DESC'],
        ['avgRating', 'DESC']
      ],
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        }
      ]
    });

    // 2. Get Top 4 New Courses (ordered by createdAt desc)
    const newCourses = await courses.findAll({
      where: { status: 'published' },
      limit: 4,
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        }
      ]
    });

    // 3. Get platform statistics
    // Students = Users with role 'user' who have NOT created any courses
    const totalStudents = await Users.count({
      where: {
        role: 'user',
        id: {
          [Op.notIn]: sequelize.literal('(SELECT DISTINCT "teacherId" FROM "courses")')
        }
      }
    });

    // Instructors = Users who have a verified profile OR who have created a course
    const totalInstructors = await Users.count({
      where: {
        id: {
          [Op.in]: sequelize.literal(`(
            SELECT "userId" FROM "user_profiles" WHERE "is_verified" = true
            UNION
            SELECT DISTINCT "teacherId" FROM "courses" WHERE "teacherId" IS NOT NULL
          )`)
        }
      }
    });

    // Courses = total published courses
    const totalCourses = await courses.count({
      where: { status: 'published' }
    });

    // Active Jobs = total published jobs
    const totalJobs = await JobListing.count({
      where: { status: 'published' }
    });

    res.json({
      status: "success",
      message: "Landing page data retrieved successfully!",
      data: {
        popularCourses,
        newCourses,
        stats: {
          students: totalStudents,
          instructors: totalInstructors,
          courses: totalCourses,
          activeJobs: totalJobs
        }
      }
    });

  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const viewCourseById = async (req, res) => {
  try {
    const { courseId } = req.params;

    // Check if user is logged in and enrolled
    let isUserEnrolled = false;
    let isAdmin = false;
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded && decoded.id) {
          userId = decoded.id;
          const enrollment = await enrollments.findOne({
            where: { userId: decoded.id, courseId }
          });
          if (enrollment) {
            isUserEnrolled = true;
          }
          if (decoded.role === 'admin') {
            isAdmin = true;
          }
        }
      } catch (err) {
        // Ignore invalid tokens, treat user as guest
      }
    }

    const course = await courses.findOne({
      where: { id: courseId },
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        },
        {
          model: sections,
          as: 'sections',
          attributes: ['id', 'title', 'position'],
          separate: true,
          order: [['position', 'ASC']],
          include: [{
            model: lessons,
            as: 'lessons',
            attributes: ['id', 'title', 'duration_secs', 'is_free_preview', 'position', 'videoUrl', 'videoPublicId'],
            separate: true,
            order: [['position', 'ASC']]
          }]
        },
        {
          model: Review,
          as: 'reviews',
          separate: true,
          order: [['createdAt', 'DESC']],
          include: [
            {
              model: Users,
              as: 'user',
              attributes: ['id', 'fullName', 'userName'],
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
      ]
    });

    if (!course) {
      return res.status(404).json({ message: "Course not found!" });
    }

    // Access control for draft/pending review/rejected courses:
    // Only allow access to enrolled students, the course teacher, or admins.
    if (course.status !== "published" && course.status !== "retired") {
      const isTeacherOfCourse = userId && userId === course.teacherId;
      if (!isUserEnrolled && !isAdmin && !isTeacherOfCourse) {
        return res.status(404).json({ message: "Course not found!" });
      }
    }

    if (course.status === "retired" && !isUserEnrolled && !isAdmin) {
      return res.status(403).json({ message: "This course has been retired and is only accessible to enrolled students." });
    }

    // Dynamically query actual student count and sync database column
    const enrolledStudentsCount = await enrollments.count({
      where: { courseId }
    });

    if (course.totalStudents !== enrolledStudentsCount) {
      await courses.update(
        { totalStudents: enrolledStudentsCount },
        { where: { id: courseId } }
      );
    }

    const courseJson = course.toJSON();
    courseJson.totalStudents = enrolledStudentsCount;

    // Hide video URLs for non-free-preview lessons if the user is not enrolled or the teacher of the course
    const isTeacherOfCourse = userId && userId === course.teacherId;
    if (courseJson.sections) {
      courseJson.sections.forEach(sec => {
        if (sec.lessons) {
          sec.lessons.forEach(les => {
            if (!isUserEnrolled && !isTeacherOfCourse && !les.is_free_preview) {
              les.videoUrl = null;
              les.videoPublicId = null;
            }
          });
        }
      });
    }

    res.json({ 
      message: "Course retrieved successfully!", 
      course: courseJson,
      isEnrolled: isUserEnrolled
    });

  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// DELETE COURSE
const deleteCourse = async (req, res) => {
  try {
    const teacherId = req.user.id
    const { courseId } = req.params

    // FIND COURSE
    const course = await courses.findOne({
      where: req.user.role === 'admin'
        ? { id: courseId }
        : { id: courseId, teacherId }
    })

    if (!course) {
      return res.status(404).json({ message: 'Course not found!' })
    }

    // Block deletion of published courses for non-admin owners
    if (req.user.role !== 'admin' && course.status === 'published') {
      return res.status(403).json({ message: "Published courses cannot be deleted by the instructor!" });
    }

    // CHECK ACTIVE ENROLLMENTS
    const enrollmentsCount = await enrollments.count({ where: { courseId } });
    if (enrollmentsCount > 0) {
      await course.update({ status: 'retired' });
      return res.json({ message: 'Course has active student enrollments. It has been retired and unlisted from the catalog.' });
    }

    // DELETE ALL LESSON VIDEOS FROM CLOUDINARY/B2 ASYNC
    const { deleteVideoAsset } = require("../utils/uploadToCloudinary");
    const allSections = await sections.findAll({ where: { courseId } })
    for (let section of allSections) {
      const allLessons = await lessons.findAll({ where: { sectionId: section.id } })
      for (let lesson of allLessons) {
        if (lesson.videoPublicId) {
          const videoUrl = lesson.videoUrl;
          const videoPublicId = lesson.videoPublicId;
          setImmediate(async () => {
            try {
              await deleteVideoAsset(videoUrl, videoPublicId);
            } catch (err) {
              console.error("[Cleanup] Failed to delete lesson video:", err.message);
            }
          });
        }
      }
    }

    // DELETE THUMBNAIL FROM CLOUDINARY
    if (course.thumbnailPublicId) {
      const thumbnailPublicId = course.thumbnailPublicId;
      setImmediate(async () => {
        try {
          await cloudinary.uploader.destroy(thumbnailPublicId);
        } catch (err) {
          console.error("[Cleanup] Failed to delete thumbnail:", err.message);
        }
      });
    }

    // DELETE COURSE (CASCADE deletes sections and lessons from DB)
    await course.destroy()

    res.json({ message: 'Course deleted successfully!' })

  } catch (error) {
    res.status(500).json({ messageError: error.message })
  }
}

// PUBLISH COURSE , ADMIN APPROVE FIRST BEFORE PUBLISH THE COURSE
/**
 * Controller to submit a course for administrator review and approval.
 * Validates that the course contains at least one section before updating its status.
 */
const submitCourse = async (req, res) => {
  try {
    const teacherId = req.user.id // declare as a teacher easy to understand
    const { courseId } = req.params

    // FIND COURSE
    const course = await courses.findOne({
      where: { id: courseId, teacherId }
    })

    if (!course) {
      return res.status(404).json({ message: 'Course not found!' })
    }

    // VALIDATE REQUIRED FIELDS FOR SUBMISSION
    if (!course.title_en || !course.title_en.trim()) {
      return res.status(400).json({ message: "Course Title is required!" });
    }
    if (!course.description || !course.description.trim()) {
      return res.status(400).json({ message: "Course Description is required!" });
    }
    if (!course.what_you_learn || !course.what_you_learn.trim()) {
      return res.status(400).json({ message: "What You Will Learn is required!" });
    }

    // VALIDATE THE SECTIONS
    const sectionCount = await sections.count({where : {courseId}})
    if (sectionCount === 0) {
      return res.status(400).json({
        message : "Please add at least one section before submitting the course!"
      })
    }

    // Check for pending course limit (admins bypass this check)
    if (req.user?.role !== 'admin') {
      const maxPendingCourses = isNaN(parseInt(process.env.MAX_PENDING_COURSES)) ? 5 : parseInt(process.env.MAX_PENDING_COURSES);
      const pendingCoursesCount = await courses.count({
        where: { teacherId, status: "pending review" }
      });
      if (pendingCoursesCount >= maxPendingCourses) {
        return res.status(400).json({
          message: "You have reached the maximum limit of courses pending review. Please wait for the administrator to review your existing submissions before submitting this course."
        });
      }
    }

    // TOGGLE PUBLISH STATUS
    await course.update({
      status : "pending review"
    })

    // Create Admin Notification
    try {
        const { admin_notifications, Users } = require("../models");
        const adminNotification = await admin_notifications.create({
            title: "New Course Submitted",
            message: `The course "${course.title_en}" has been submitted for review by ${req.user.fullName || "an instructor"}.`,
            is_read: false,
            userId: teacherId,
            courseId: course.id
        });

        // Populated emit payload
        const populatedNotification = await admin_notifications.findOne({
            where: { id: adminNotification.id },
            include: [
                {
                    model: Users,
                    as: "user",
                    attributes: { exclude: ["password"] }
                },
                {
                    model: require("../models").courses,
                    as: "course",
                    attributes: ["id", "title_en", "price"]
                }
            ]
        });
        const { sendAdminNotification } = require("../utils/socket");
        sendAdminNotification(populatedNotification);
    } catch (notifErr) {
        console.error("Failed to create/send admin notification for course submission:", notifErr.message);
    }

    res.json({ message: 'Course submitted for review successfully!' });

    // Send course submission email to admins asynchronously in the background
    setImmediate(async () => {
        try {
            const fs = require('fs');
            const path = require('path');
            const settingsPath = path.join(__dirname, '../config/adminSettings.json');
            let emailNewCourse = true;
            try {
                if (fs.existsSync(settingsPath)) {
                    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
                    emailNewCourse = settings.emailNewCourse !== false;
                }
            } catch (e) {
                // default to true
            }

            if (emailNewCourse) {
                const { Users } = require('../models');
                const admins = await Users.findAll({ where: { role: 'admin' } });
                const { getAdminCourseSubmissionNotificationEmail } = require('../utils/emailTemplates');
                const sendEmail = require('../utils/sendEmail');
                
                const teacher = await Users.findByPk(teacherId);

                for (const admin of admins) {
                    if (admin.email) {
                        try {
                            await sendEmail(
                                admin.email,
                                `PlovDev Admin - New Course Submitted for Review`,
                                getAdminCourseSubmissionNotificationEmail(admin.fullName, teacher.fullName, course.title_en)
                            );
                        } catch (err) {
                            console.error("Failed to send admin course submission notification:", err.message);
                        }
                    }
                }
            }
        } catch (emailErr) {
            console.error("Failed to send admin notifications:", emailErr.message);
        }
    });

  } catch (error) {
    res.status(500).json({ messageError: error.message })
  }
}

// GET ALL COURSES FOR TEACHER
const getTeacherCourses = async (req, res) => {
  try {
    const teacherId = req.user.id

    const teacherCourses = await courses.findAll({
      where: { teacherId },
      include: [{
        model: Users,
        as: 'teacher',
        attributes: ['id', 'fullName', 'userName']
      },
      {
        model : categories , 
        as : "category" , attributes : ["id" , "name" , "iconUrl"],
        through : {attributes : []}
      },
      {
        model: sections,
        as: 'sections',
        attributes: ['id'],
        include: [{
          model: lessons,
          as: 'lessons',
          attributes: ['id', 'duration_secs']
        }]
      }
    ]
    })

    const coursesWithDuration = teacherCourses.map(course => {
      let totalSecs = 0;
      if (course.sections) {
        course.sections.forEach(sec => {
          if (sec.lessons) {
            sec.lessons.forEach(less => {
              totalSecs += (less.duration_secs || 0);
            });
          }
        });
      }
      
      const courseJson = course.toJSON();
      courseJson.total_duration_secs = totalSecs;
      return courseJson;
    });

    res.json({
      message: 'Teacher courses retrieved successfully!',
      total: coursesWithDuration.length,
      courses: coursesWithDuration
    })
  
  } catch (error) {
    return res.status(500).json(error.message)
  }
}


// FOR TEACHER WHO WANT TO UPDATE THEIR COUSE 
const getTeacherCoursesById = async (req, res) => {
  try {
    const teacherId = req.user.id
    const {courseId} = req.params

    const teacherCourses = await courses.findOne({
      where: { teacherId , id : courseId },
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        {
          model: categories,
          as: 'category',
          attributes: ['id', 'name', 'iconUrl'],
          through: { attributes: [] }
        },
        {
          model: sections,
          as: 'sections',
          attributes: ['id', 'title', 'position'],
          separate: true,
          order: [['position', 'ASC']],
          include: [
            {
              model: lessons,
              as: 'lessons',
              attributes: ['id', 'title', 'duration_secs', 'is_free_preview', 'position', 'videoUrl', 'videoPublicId'],
              separate: true,
              order: [['position', 'ASC']]
            },
            {
              model: Quiz,
              as: 'quiz',
              include: [
                {
                  model: QuizQuestion,
                  as: 'questions'
                }
              ]
            }
          ]
        }
      ]
    })

    res.json({
      message: 'Teacher courses retrieved successfully!',
      courses: teacherCourses
    })

  } catch (error) {
    res.status(500).json({ messageError: error.message })
  }
}

// VIEW COURSE FOR STUDENT
const viewCourseContent = async (req, res) => {
  try {
    const { courseId } = req.params
    const userId = req.user.id
    const userRole = req.user.role

    const course = await courses.findOne({
      where: { id: courseId },
      include: [
        {
          model: Users,
          as: 'teacher',
          attributes: ['id', 'fullName', 'userName']
        },
        {
          model: sections,
          as: 'sections',
          include: [
            {
              model: lessons,
              as: 'lessons',
              attributes: ['id', 'title', 'duration_secs', 'is_free_preview', 'position']
              // videoUrl is NOT included here for security
            }
          ]
        }
      ]
    })

    if (!course) {
      return res.status(404).json({ message: 'Course not found!' })
    }

    if (course.status === "retired" && userRole !== 'admin') {
      const isEnrolled = await enrollments.findOne({ where: { userId, courseId } });
      if (!isEnrolled) {
        return res.status(403).json({ message: "This course has been retired and is only accessible to enrolled students." });
      }
    }

    res.json({
      message: 'Course content retrieved successfully!',
      course
    })

  } catch (error) {
    res.status(500).json({ messageError: error.message })
  }
}


// ARCHIEVED COURSE
// need this for teacher to archive published course
const archiveCourse = async (req, res) => {
  try {
    const { courseId } = req.params
    const teacherId = req.user.id

    const course = await courses.findOne({
      where: { id: courseId, teacherId }
    })

    if (!course) {
      return res.status(404).json({ message: 'Course not found!' })
    }

    if (course.status !== 'published') {
      return res.status(400).json({ message: 'Only published courses can be archived!' })
    }

    await course.update({
      status: 'archived',
      archivedAt: new Date()
    })

    res.json({ message: 'Course archived successfully!' })

  } catch (error) {
    res.status(500).json({ messageError: error.message })
  }
}


// GET LESSON Q&A POSTS FOR STUDENTS
const getLessonQaPosts = async (req, res) => {
  try {
    const { lessonId } = req.params;

    const qaPosts = await QaPost.findAll({
      where: { lessonId },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['id', 'fullName', 'userName'],
          include: [
            {
              model: user_profiles,
              as: 'userProfile',
              attributes: ['profileUrl']
            }
          ]
        },
        {
          model: QaReply,
          as: 'replies',
          include: [
            {
              model: Users,
              as: 'user',
              attributes: ['id', 'fullName', 'userName', 'role'],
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
      order: [
        ['createdAt', 'ASC'],
        [{ model: QaReply, as: 'replies' }, 'createdAt', 'ASC']
      ]
    });

    res.status(200).json({
      status: 'success',
      message: 'Lesson Q&A posts retrieved successfully.',
      data: qaPosts
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// CREATE A Q&A POST FOR A LESSON
const createQaPost = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { body } = req.body;
    const userId = req.user.id;

    if (!body) {
      return res.status(400).json({ message: "Question content is required!" });
    }

    const lesson = await lessons.findByPk(lessonId, {
      include: [{
        model: sections,
        as: 'section',
        include: [{
          model: courses,
          as: 'course',
          attributes: ['id', 'teacherId']
        }]
      }]
    });

    if (!lesson) {
      return res.status(404).json({ message: "Lesson not found!" });
    }

    const teacherId = lesson?.section?.course?.teacherId;
    if (teacherId && String(teacherId) === String(userId)) {
      return res.status(403).json({ message: "You cannot ask questions on your own course." });
    }

    const post = await QaPost.create({
      body,
      is_answered: false,
      lessonId,
      userId
    });

    // Create Then Fetch Pattern
    const newPost = await QaPost.findOne({
      where: { id: post.id },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['id', 'fullName', 'userName'],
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

    // Create and send real-time system notification to the instructor/teacher
    if (teacherId && String(teacherId) !== String(userId)) {
      try {
        const { admin_notifications } = require("../models");
        const studentName = newPost.user?.fullName || "A student";
        const notification = await admin_notifications.create({
          title: "New Q&A Question",
          message: `${studentName} asked a question on "${lesson?.title || 'Lesson'}".`,
          is_read: false,
          userId: userId,
          courseId: lesson?.section?.course?.id || null,
          recipientId: teacherId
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
        sendUserNotification(teacherId, populatedNotification);
      } catch (notifErr) {
        console.error("Failed to create/send teacher notification for Q&A post:", notifErr.message);
      }
    }

    // Emit Socket.io notifications
    if (req.io) {
      // 1. Notify students on same lesson
      req.io.to(`lesson-${lessonId}`).emit('new-post', newPost);

      // 2. Fetch course information to find the teacher's ID
      try {
        const lesson = await lessons.findByPk(lessonId, {
          include: [{
            model: sections,
            as: 'section',
            include: [{
              model: courses,
              as: 'course',
              attributes: ['id', 'teacherId']
            }]
          }]
        });
        const teacherId = lesson?.section?.course?.teacherId;
        if (teacherId) {
          // Format for teacher's list schema
          const formattedForTeacher = {
            id: newPost.id,
            body: newPost.body,
            is_answered: newPost.is_answered,
            createdAt: newPost.createdAt,
            repliesCount: 0,
            student: {
              id: newPost.user?.id,
              fullName: newPost.user?.fullName || 'Anonymous',
              email: newPost.user?.email || '',
              profileUrl: newPost.user?.userProfile?.profileUrl || null
            },
            course: {
              id: lesson?.section?.course?.id,
              title_en: lesson?.section?.course?.title_en || ''
            },
            lesson: {
              id: lesson?.id,
              title: lesson?.title || ''
            }
          };
          req.io.to(`teacher-${teacherId}`).emit('new-question', formattedForTeacher);
        }
      } catch (err) {
        console.error("Failed to emit teacher socket event:", err.message);
      }
    }

    res.status(201).json({
      status: 'success',
      message: 'Question posted successfully.',
      data: newPost
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// REPLY TO A Q&A POST
const createQaReply = async (req, res) => {
  try {
    const { postId } = req.params;
    const { body } = req.body;
    const userId = req.user.id;

    if (!body) {
      return res.status(400).json({ message: "Reply body is required!" });
    }

    const post = await QaPost.findByPk(postId, {
      include: [
        {
          model: lessons,
          as: 'lesson',
          include: [{
            model: sections,
            as: 'section',
            include: [{
              model: courses,
              as: 'course',
              attributes: ['id', 'teacherId']
            }]
          }]
        }
      ]
    });

    if (!post) {
      return res.status(404).json({ message: "Q&A post not found!" });
    }

    const reply = await QaReply.create({
      body,
      postId,
      userId
    });

    // If the replier is the course instructor/teacher, mark the post as answered
    const course = post.lesson?.section?.course;
    if (course && course.teacherId === userId) {
      await post.update({ is_answered: true });
    }

    // Create Then Fetch Pattern
    const newReply = await QaReply.findOne({
      where: { id: reply.id },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['id', 'fullName', 'userName', 'role'],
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

    // Notify the student (post creator) if another user replies
    if (post.userId !== userId) {
      // 1. Create and send real-time system notification
      try {
        const { admin_notifications } = require("../models");
        const replier = await Users.findByPk(userId);
        const notification = await admin_notifications.create({
          title: "New Q&A Reply",
          message: `${replier?.fullName || "Someone"} replied to your question on ${post.lesson?.title || 'Lesson'}.`,
          is_read: false,
          userId: userId,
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

      // 2. Send email notification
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
              <p>Someone has replied to your question on the lesson: <strong>${post.lesson?.title || 'Lesson'}</strong>.</p>
              
              <div style="background-color: #f9f9f9; padding: 15px; border-left: 4px solid #00bcd4; margin: 15px 0;">
                <p style="margin: 0; color: #555; font-style: italic;">"${post.body}"</p>
              </div>
              
              <p><strong>Response:</strong></p>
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
    }

    // Notify the course teacher/instructor if the replier is NOT the teacher
    const teacherId = course?.teacherId;
    if (teacherId && String(teacherId) !== String(userId) && String(teacherId) !== String(post.userId)) {
      try {
        const { admin_notifications } = require("../models");
        const replier = newReply.user;
        const notification = await admin_notifications.create({
          title: "New Q&A Reply",
          message: `${replier?.fullName || "A student"} replied to a question on "${post.lesson?.title || 'Lesson'}".`,
          is_read: false,
          userId: userId,
          courseId: course?.id || null,
          recipientId: teacherId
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
        sendUserNotification(teacherId, populatedNotification);
      } catch (notifErr) {
        console.error("Failed to create/send teacher notification for Q&A reply:", notifErr.message);
      }
    }

    if (req.io) {
      req.io.to(`thread-${postId}`).emit('new-reply', newReply);
    }

    res.status(201).json({
      status: 'success',
      message: 'Reply posted successfully.',
      data: newReply
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// DELETE A Q&A REPLY
const deleteQaReply = async (req, res) => {
  try {
    const { replyId, postId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    const reply = await QaReply.findByPk(replyId);
    if (!reply) {
      return res.status(404).json({ message: "Reply not found!" });
    }

    const actualPostId = reply.postId || postId;

    // Check if the user is the creator of the parent thread/post (owner of the chat room)
    const post = await QaPost.findByPk(actualPostId);
    const isThreadCreator = post && String(post.userId) === String(userId);

    // Teachers/Instructors/Admins can delete anything.
    // Students can delete if they sent the reply OR if they are the creator of the thread.
    if (userRole !== "teacher" && userRole !== "admin" && userRole !== "instructor" && 
        String(reply.userId) !== String(userId) && !isThreadCreator) {
      return res.status(403).json({ message: "You are not authorized to delete this reply!" });
    }

    await reply.destroy();

    if (req.io && actualPostId) {
      req.io.to(`thread-${actualPostId}`).emit('reply-deleted', { replyId, postId: actualPostId });
      req.io.to(`thread-${actualPostId}`).emit('delete-reply', { replyId, postId: actualPostId });
    }

    res.status(200).json({
      status: 'success',
      message: 'Reply deleted successfully.'
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// UPDATE A Q&A REPLY (EDIT)
const updateQaReply = async (req, res) => {
  try {
    const { replyId } = req.params;
    const { text } = req.body;
    const userId = req.user.id;

    if (!text || text.trim() === "") {
      return res.status(400).json({ message: "Text content cannot be empty!" });
    }

    const reply = await QaReply.findByPk(replyId);
    if (!reply) {
      return res.status(404).json({ message: "Reply not found!" });
    }

    // Only the creator of the reply is authorized to edit it
    if (String(reply.userId) !== String(userId)) {
      return res.status(403).json({ message: "You are not authorized to edit this reply!" });
    }

    reply.body = text;
    reply.text = text;
    await reply.save();

    if (req.io && reply.postId) {
      req.io.to(`thread-${reply.postId}`).emit('reply-updated', { 
        replyId, 
        postId: reply.postId, 
        text: reply.text,
        body: reply.body
      });
      req.io.to(`thread-${reply.postId}`).emit('update-reply', { 
        replyId, 
        postId: reply.postId, 
        text: reply.text,
        body: reply.body
      });
    }

    res.status(200).json({
      status: 'success',
      message: 'Reply updated successfully.',
      data: reply
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// UPDATE A Q&A POST (EDIT MAIN QUESTION)
const updateQaPost = async (req, res) => {
  try {
    const { postId } = req.params;
    const { body } = req.body;
    const userId = req.user.id;

    if (!body || body.trim() === "") {
      return res.status(400).json({ message: "Question content cannot be empty!" });
    }

    const post = await QaPost.findByPk(postId);
    if (!post) {
      return res.status(404).json({ message: "Question not found!" });
    }

    // Only the creator of the question is authorized to edit it
    if (String(post.userId) !== String(userId)) {
      return res.status(403).json({ message: "You are not authorized to edit this question!" });
    }

    post.body = body;
    await post.save();

    if (req.io) {
      req.io.to(`thread-${postId}`).emit('thread-updated', { 
        postId, 
        body: post.body 
      });
      req.io.to(`thread-${postId}`).emit('update-thread', { 
        postId, 
        body: post.body 
      });
    }

    res.status(200).json({
      status: 'success',
      message: 'Question updated successfully.',
      data: post
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// DELETE A Q&A POST/THREAD
const deleteQuestionThread = async (req, res) => {
  try {
    const { postId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    const post = await QaPost.findByPk(postId);
    if (!post) {
      return res.status(404).json({ message: "Question not found!" });
    }

    // Teachers/Instructors/Admins can delete any thread.
    // Students can delete the thread if they are the creator.
    if (userRole !== "teacher" && userRole !== "admin" && userRole !== "instructor" && String(post.userId) !== String(userId)) {
      return res.status(403).json({ message: "You are not authorized to delete this discussion!" });
    }

    // Delete all replies first
    await QaReply.destroy({ where: { postId } });

    // Delete the post
    await post.destroy();

    if (req.io) {
      req.io.to(`thread-${postId}`).emit('thread-deleted', { postId });
      req.io.to(`thread-${postId}`).emit('post-deleted', { postId });
    }

    res.status(200).json({
      status: 'success',
      message: 'Discussion deleted successfully.'
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// ASYNC COURSE CREATION (background file uploads)
// POST /api/v1/courses/async-create
//
// Accepts a single multipart request with:
//   - meta      : JSON string with all course/section/lesson metadata
//   - thumbnail : (optional) image file
//   - video_0, video_1, ... : (optional) lesson video files in order
//
// Responds immediately with { jobId, courseId } so the user can navigate away.
// All Cloudinary uploads happen in the background via setImmediate().
// ─────────────────────────────────────────────────────────────────────────────
const { processUploadJob } = require("../utils/backgroundUpload");
const { UploadJob } = require("../models");
const crypto = require("crypto");

const createCourseAsync = async (req, res) => {
  try {
    const teacherId = req.user.id;

    // Parse metadata JSON from the 'meta' form field
    let meta;

    try {
      meta = JSON.parse(req.body.meta || "{}");
    } catch {
      return res.status(400).json({ message: "Invalid metadata JSON in 'meta' field" });
    }

    const { course: courseMeta = {}, sections: sectionsMeta = [], submitForReview = true } = meta;

    // Check for pending course limit (admins bypass this check, and drafts bypass this check)
    if (req.user?.role !== 'admin' && submitForReview) {
      const maxPendingCourses = isNaN(parseInt(process.env.MAX_PENDING_COURSES)) ? 5 : parseInt(process.env.MAX_PENDING_COURSES);
      const pendingCoursesCount = await courses.count({
        where: { teacherId, status: "pending review" }
      });
      if (pendingCoursesCount >= maxPendingCourses) {
        return res.status(400).json({
          message: "You have reached the maximum limit of courses pending review. Please wait for the administrator to review your existing submissions before creating a new course."
        });
      }
    }

    if (!courseMeta.title_en || !courseMeta.title_en.trim()) {
      return res.status(400).json({ message: "Course title is required!" });
    }

    if (courseMeta.title_en.length > 80) {
      return res.status(400).json({ message: "Course title cannot exceed 80 characters!" });
    }
    if (courseMeta.description && courseMeta.description.length > 1500) {
      return res.status(400).json({ message: "Course description cannot exceed 1500 characters!" });
    }
    if (courseMeta.what_you_learn && courseMeta.what_you_learn.length > 600) {
      return res.status(400).json({ message: "What You Will Learn outcomes cannot exceed 600 characters!" });
    }

    const parsedPrice = courseMeta.price ? parseFloat(courseMeta.price) : 0;
    const parsedOriginalPrice = courseMeta.original_price ? parseFloat(courseMeta.original_price) : 0;

    // VALIDATE PRICING
    if (parsedPrice < 0 || parsedOriginalPrice < 0) {
      return res.status(400).json({ message: "Price cannot be negative!" });
    }
    if (parsedOriginalPrice > 100 || parsedPrice > 100) {
      return res.status(400).json({ message: "Price cannot be more than 100!" });
    }
    if (parsedPrice > parsedOriginalPrice) {
      return res.status(400).json({ message: "Discounted price cannot be greater than the original price!" });
    }

    // ── Create Course in DB (no files yet — thumbnail/video URLs come later) ─
    const course = await courses.create({
      title_en: courseMeta.title_en.trim(),
      description: courseMeta.description || null,
      what_you_learn: courseMeta.what_you_learn || null,
      price: parsedPrice,
      original_price: parsedOriginalPrice,
      status: "draft",
      teacherId,
      meta_title: courseMeta.meta_title || null,
      meta_keywords: courseMeta.meta_keywords || null,
      meta_description: courseMeta.meta_description || null,
    });

    if (courseMeta.category_id) {
      await course_categories.create({
        courseId: course.id,
        categoryId: parseInt(courseMeta.category_id),
      });
    }

    // ── Create Sections & Lessons in DB ──────────────────────────────────────
    // videoTasks maps videoIndex → lessonId for the background worker
    const videoTasks = [];

    for (let i = 0; i < sectionsMeta.length; i++) {
      const secMeta = sectionsMeta[i];

      const { sections: sectionsModel } = require("../models");

      const section = await sectionsModel.create({
        title: secMeta.title || `Section ${i + 1}`,
        position: i + 1,
        courseId: course.id,
      });

      for (let j = 0; j < (secMeta.lessons || []).length; j++) {
        const lessMeta = secMeta.lessons[j];

        const lesson = await lessons.create({
          title: lessMeta.title || `Lesson ${j + 1}`,
          is_free_preview: lessMeta.is_free_preview === true || lessMeta.is_free_preview === "true",
          position: j + 1,
          sectionId: section.id,
          videoUrl: lessMeta.videoUrl || null,
          videoPublicId: lessMeta.videoPublicId || null,
          duration_secs: lessMeta.duration_secs ? parseInt(lessMeta.duration_secs) : 0,
        });

        // If this lesson has a video file, and has not been pre-uploaded, register it for the background worker
        if (lessMeta.hasVideo && !lessMeta.videoUrl && lessMeta.videoIndex !== null && lessMeta.videoIndex !== undefined) {
          const videoKey = `video_${lessMeta.videoIndex}`;
          const videoFile = req.files?.[videoKey]?.[0];
          if (videoFile) {
            videoTasks.push({
              lessonId: lesson.id,
              filePath: videoFile.path,
              title: lesson.title,
              duration_secs: lessMeta.duration_secs ? parseInt(lessMeta.duration_secs) : 0,
            });
          }
        }
      }

      // ── Create Quiz for this section if it has one ──────────────────────────
      if (secMeta.quiz && Array.isArray(secMeta.quiz.questions) && secMeta.quiz.questions.length > 0) {
        const { Quiz, QuizQuestion } = require("../models");
        const quiz = await Quiz.create({
          title: secMeta.quiz.title || "Quiz Title",
          sectionId: section.id,
          courseId: course.id,
        });
        const questionsToInsert = secMeta.quiz.questions.map((q) => ({
          question: q.question,
          options: q.options,         // JSONB — pass array directly, no JSON.stringify
          correct_answer: q.correct_answer,
          explanation: q.explanation || "",
          position: q.position,
          quizId: quiz.id,
        }));
        await QuizQuestion.bulkCreate(questionsToInsert);
      }
    }

    // ── Create Upload Job record ──────────────────────────────────────────────
    const jobId = crypto.randomUUID();
    await UploadJob.create({
      id: jobId,
      userId: teacherId,
      courseId: course.id,
      status: "pending",
      progress: 0,
      message: "Queued for upload...",
    });

    // ── Respond immediately — user can navigate away now ─────────────────────
    res.status(202).json({
      message: "Course created! Files are uploading in the background.",
      jobId,
      courseId: course.id,
    });

    // ── Launch background worker after response is flushed ───────────────────
    const thumbnailFile = req.files?.thumbnail?.[0];
    let thumbnailBuffer = null;
    if (thumbnailFile) {
      if (thumbnailFile.buffer) {
        thumbnailBuffer = thumbnailFile.buffer;
      } else if (thumbnailFile.path) {
        try {
          const fs = require("fs");
          thumbnailBuffer = fs.readFileSync(thumbnailFile.path);
          fs.unlink(thumbnailFile.path, (err) => {
            if (err) console.error("[createCourseAsync] Failed to delete temp thumbnail file:", err.message);
          });
        } catch (err) {
          console.error("[createCourseAsync] Failed to read thumbnail file from disk:", err.message);
        }
      }
    }
    const io = req.io;

    setImmediate(() => {
      processUploadJob(jobId, teacherId, course.id, thumbnailBuffer, videoTasks, io, submitForReview)
        .catch((err) => {
          console.error("[createCourseAsync] Background worker crash:", err.message);
        });
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

module.exports = {
  createCourse,
  viewCourse,
  viewCourseById,
  updateCourse,
  deleteCourse,
  submitCourse ,
  getTeacherCourses,
  getTeacherCoursesById,
  viewCourseContent,
  archiveCourse,
  viewLandingPage,
  getLessonQaPosts,
  createQaPost,
  createQaReply,
  deleteQaReply,
  updateQaReply,
  updateQaPost,
  deleteQuestionThread,
  createCourseAsync,
};

