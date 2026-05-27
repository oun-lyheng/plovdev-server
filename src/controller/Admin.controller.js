const { jobListings, courses, Users, TeacherPayout, sections, lessons, categories } = require('../models');
const AppError = require('../utils/appError');

// Approve Job Listing
const approveJob = async (req, res) => {
    const { id } = req.params;
    const job = await jobListings.findByPk(id);

    if (!job) {
        throw new AppError('Job not found', 404);
    }

    await job.update({ status: 'published', publishedAt: new Date() });
    res.status(200).json({
        status: 'success',
        message: 'Job approved successfully',
        data: job
    });
};

// Reject Job Listing
const rejectJob = async (req, res) => {
    const { id } = req.params;
    const job = await jobListings.findByPk(id);

    if (!job) {
        throw new AppError('Job not found', 404);
    }

    await job.update({ status: 'rejected', rejectedAt: new Date() });
    res.status(200).json({
        status: 'success',
        message: 'Job rejected successfully',
        data: job
    });
};

// Get All Courses for Admin Dashboard (with Stats & Pagination)
const getAdminCourses = async (req, res) => {
    const { page = 1, limit = 10, status } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = status ? { status } : {};

    // Get stats for dashboard top cards
    const totalCourses = await courses.count();
    const publishedCourses = await courses.count({ where: { status: 'published' } });
    const pendingCourses = await courses.count({ where: { status: 'pending review' } });
    const archivedCourses = await courses.count({ where: { status: 'archived' } });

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
                attributes: ['id', 'fullName', 'userName', 'email']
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
                archivedCourses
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
    const { receipt_url } = req.body;

    const payout = await TeacherPayout.findByPk(id);

    if (!payout) {
        throw new AppError('Payout request not found', 404);
    }

    if (payout.status !== 'PENDING') {
        throw new AppError('Payout request is already processed', 400);
    }

    await payout.update({
        status: 'APPROVED',
        paidAt: new Date(),
        receipt_url: receipt_url || null
    });

    // Create Then Fetch Pattern
    const updatedPayout = await TeacherPayout.findOne({
        where: { id },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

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

    if (payout.status !== 'PENDING') {
        throw new AppError('Payout request is already processed', 400);
    }

    await payout.update({
        status: 'REJECTED'
    });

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

// Get All Payout Requests Pending Review
const getPendingPayouts = async (req, res) => {
    const pendingPayouts = await TeacherPayout.findAll({
        where: { status: 'PENDING' },
        include: [{ model: Users, as: 'teacher', attributes: ['id', 'fullName', 'userName'] }]
    });

    res.status(200).json({
        status: 'success',
        message: 'Pending payout requests retrieved successfully',
        data: pendingPayouts
    });
};

module.exports = {
    approveJob,
    rejectJob,
    getAdminCourses,
    getAdminCourseById,
    approveCourse,
    rejectCourse,
    getPendingCourses,
    approvePayout,
    rejectPayout,
    getPendingPayouts
};