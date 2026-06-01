const { Op } = require("sequelize");
const { sequelize, enrollments, courses, Users, course_progress, sections, lessons, LessonProgress } = require("../models");
const AppError = require("../utils/appError");

/**
 * Helper function to query the lesson immediately following the user's last accessed lesson,
 * or return the first lesson in the course if no progress is recorded.
 */
const getUpNextLesson = async (courseId, userId, lastLessonId) => {
    // 1. Get all sections of this course ordered by position
    const courseSections = await sections.findAll({
        where: { courseId },
        order: [['position', 'ASC']],
        attributes: ['id']
    });
    const sectionIds = courseSections.map(s => s.id);
    if (sectionIds.length === 0) return null;

    // 2. Get all lessons in these sections ordered by section position and lesson position
    const courseLessons = await lessons.findAll({
        where: { sectionId: { [Op.in]: sectionIds } },
        include: [{
            model: sections,
            as: 'section',
            attributes: ['id', 'position']
        }],
        order: [
            [{ model: sections, as: 'section' }, 'position', 'ASC'],
            ['position', 'ASC']
        ]
    });

    if (courseLessons.length === 0) return null;

    if (!lastLessonId) {
        // Return the first lesson
        return courseLessons[0];
    }

    // Find the index of the last accessed lesson
    const lastIndex = courseLessons.findIndex(l => l.id === lastLessonId);
    if (lastIndex === -1 || lastIndex === courseLessons.length - 1) {
        // Either not found or it was the last lesson. Return the first uncompleted lesson:
        const completed = await LessonProgress.findAll({
            where: { userId, is_complete: true },
            attributes: ['lessonId']
        });
        const completedIds = completed.map(c => c.lessonId);
        const uncompleted = courseLessons.find(l => !completedIds.includes(l.id));
        return uncompleted || courseLessons[courseLessons.length - 1]; // fallback to last lesson
    }

    // Return the next lesson in the ordered list
    return courseLessons[lastIndex + 1];
};

// GET STUDENT'S ENROLLED COURSES WITH PROGRESS
const getMyEnrolledCourses = async (req, res) => {
    const userId = req.user.id;

    const userEnrollments = await enrollments.findAll({
        where: { userId },
        include: [
            {
                model: courses,
                as: "course",
                include: [
                    {
                        model: Users,
                        as: "teacher",
                        attributes: ["id", "fullName", "userName"]
                    },
                    {
                        model: course_progress,
                        as: "course_progress",
                        where: { userId },
                        required: false // in case progress hasn't been instantiated yet
                    }
                ]
            }
        ],
        order: [["enrollmentAt", "DESC"]]
    });

    const enrollmentsWithUpNext = [];
    for (const enroll of userEnrollments) {
        const enrollJson = enroll.toJSON();
        if (enrollJson.course) {
            const courseId = enrollJson.course.id;
            const progress = enrollJson.course.course_progress?.[0]; // course hasMany progress
            
            // Resolve the lastLessonId if progress exists
            const lastLessonId = progress?.lastLessonId || null;
            const isCompleted = progress?.is_completed || false;
            
            // Calculate Up Next Lesson (if completed, fetch the first lesson for rewatching)
            const upNext = isCompleted
                ? await getUpNextLesson(courseId, userId, null)
                : await getUpNextLesson(courseId, userId, lastLessonId);
            enrollJson.course.upNextLesson = upNext ? {
                id: upNext.id,
                title: upNext.title,
                position: upNext.position
            } : null;
        }
        enrollmentsWithUpNext.push(enrollJson);
    }

    res.status(200).json({
        status: "success",
        message: "Enrolled courses retrieved successfully",
        data: enrollmentsWithUpNext
    });
};

// GET ALL ENROLLMENTS FOR ADMIN
const getAllEnrollments = async (req, res) => {
    const allEnrollments = await enrollments.findAll({
        include: [
            {
                model: Users,
                as: "user",
                attributes: { exclude: ["password"] }
            },
            {
                model: courses,
                as: "course",
                attributes: ["id", "title_en", "price", "status"]
            }
        ],
        order: [["enrollmentAt", "DESC"]]
    });

    res.status(200).json({
        status: "success",
        message: "All enrollments retrieved successfully",
        data: allEnrollments
    });
};

module.exports = {
    getMyEnrolledCourses,
    getAllEnrollments
};
