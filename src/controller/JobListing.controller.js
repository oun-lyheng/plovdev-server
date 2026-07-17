const { Op } = require('sequelize');
const { JobListing, JobApplication, Users, JobCloseFeedback } = require('../models');
const AppError = require('../utils/appError');
const cloudinary = require('../config/cloudinary');
const { uploadBufferImageToCloudinary } = require('../utils/uploadToCloudinary');

const validateJobData = (data) => {
    const errors = {};
    const {
        title,
        company_name,
        location,
        experience,
        salary_min,
        salary_max,
        open_positions,
        skills,
        description,
        contact_email,
        apply,
        expires_at,
        company_logo
    } = data;

    if (!company_logo || !company_logo.trim()) {
        errors.company_logo = 'Company logo is required';
    }

    if (!title || !title.trim()) {
        errors.title = 'Job title is required';
    } else if (title.trim().length < 5 || title.trim().length > 100) {
        errors.title = 'Job title must be between 5 and 100 characters';
    }

    if (!company_name || !company_name.trim()) {
        errors.company_name = 'Company name is required';
    } else if (company_name.trim().length < 2 || company_name.trim().length > 100) {
        errors.company_name = 'Company name must be between 2 and 100 characters';
    }

    if (!location || !location.trim()) {
        errors.location = 'Location is required';
    } else if (location.trim().length < 5 || location.trim().length > 150) {
        errors.location = 'Location must be between 5 and 150 characters';
    }

    if (!experience || !experience.trim()) {
        errors.experience = 'Experience level is required';
    } else if (experience.trim().length > 50) {
        errors.experience = 'Experience level must not exceed 50 characters';
    }

    if (salary_min === undefined || salary_min === null || salary_min === '') {
        errors.salary_min = 'Minimum salary is required';
    } else {
        const minVal = parseFloat(salary_min);
        if (isNaN(minVal) || minVal < 0 || salary_min.toString().includes('-')) {
            errors.salary_min = 'Minimum salary must be a positive number';
        } else if (minVal > 100000) {
            errors.salary_min = 'Minimum salary cannot exceed $100,000';
        }
    }

    if (salary_max === undefined || salary_max === null || salary_max === '') {
        errors.salary_max = 'Maximum salary is required';
    } else {
        const maxVal = parseFloat(salary_max);
        if (isNaN(maxVal) || maxVal < 0 || salary_max.toString().includes('-')) {
            errors.salary_max = 'Maximum salary must be a positive number';
        } else if (maxVal > 100000) {
            errors.salary_max = 'Maximum salary cannot exceed $100,000';
        }
    }

    if (!errors.salary_min && !errors.salary_max &&
        salary_min !== undefined && salary_min !== null && salary_min !== '' &&
        salary_max !== undefined && salary_max !== null && salary_max !== '') {
        const minVal = parseFloat(salary_min);
        const maxVal = parseFloat(salary_max);
        if (!isNaN(minVal) && !isNaN(maxVal) && minVal > maxVal) {
            errors.salary_max = 'Maximum salary cannot be less than minimum salary';
        }
    }

    if (open_positions === undefined || open_positions === null || open_positions === '') {
        errors.open_positions = 'Open positions is required';
    } else {
        const positions = parseInt(open_positions);
        if (isNaN(positions) || positions < 1 || positions > 1000) {
            errors.open_positions = 'Open positions must be between 1 and 1000';
        }
    }

    if (!skills || !Array.isArray(skills) || skills.length === 0) {
        errors.skills = 'At least 1 required skill is required';
    } else if (skills.length > 20) {
        errors.skills = 'You cannot have more than 20 skill tags';
    } else if (skills.some(s => typeof s !== 'string' || s.length > 50)) {
        errors.skills = 'Each skill tag must not exceed 50 characters';
    }

    if (!description || !description.trim()) {
        errors.description = 'Job description is required';
    } else if (description.trim().length < 50 || description.trim().length > 5000) {
        errors.description = 'Job description must be between 50 and 5000 characters';
    }

    if (!contact_email || !contact_email.trim()) {
        errors.contact_email = 'HR contact email is required';
    } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(contact_email.trim())) {
            errors.contact_email = 'Please enter a valid email address';
        }
    }

    if (apply && apply.trim()) {
        const urlStr = apply.trim();
        if (!urlStr.startsWith('http://') && !urlStr.startsWith('https://')) {
            errors.apply = 'Apply link must start with http:// or https://';
        } else {
            try {
                new URL(urlStr);
            } catch (e) {
                errors.apply = 'Please enter a valid URL';
            }
        }
    }

    if (!expires_at) {
        errors.expires_at = 'Application deadline is required';
    } else {
        const deadline = new Date(expires_at);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (deadline <= today) {
            errors.expires_at = 'Application deadline must be a future date';
        }
    }

    return errors;
};


// GET /api/v1/jobs (Public route for students/guests)
const getJobListings = async (req, res) => {
    const { page = 1, limit = 10, search, location, emp_type } = req.query;
    const offset = (page - 1) * limit;

    const whereClause = {
        status: 'published',
        // Check if the job hasn't expired yet
        [Op.or]: [
            { expires_at: null },
            { expires_at: { [Op.gt]: new Date() } }
        ]
    };

    // If search is provided, filter by title, company_name, location or description
    if (search) {
        whereClause[Op.and] = [
            {
                [Op.or]: [
                    { title: { [Op.iLike]: `%${search}%` } },
                    { company_name: { [Op.iLike]: `%${search}%` } },
                    { description: { [Op.iLike]: `%${search}%` } },
                    { location: { [Op.iLike]: `%${search}%` } }
                ]
            }
        ];
    }

    if (location) {
        whereClause.location = { [Op.iLike]: `%${location}%` };
    }

    if (emp_type) {
        whereClause.emp_type = emp_type;
    }

    const { count, rows: jobs } = await JobListing.findAndCountAll({
        where: whereClause,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['publishedAt', 'DESC']]
    });

    res.status(200).json({
        status: 'success',
        message: 'Job listings retrieved successfully',
        data: {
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

// GET /api/v1/jobs/:id (Public route)
const getJobListingById = async (req, res) => {
    const { id } = req.params;

    const job = await JobListing.findOne({
        where: {
            id,
            status: 'published'
        }
    });

    if (!job) {
        throw new AppError('Job listing not found or is no longer active', 404);
    }

    res.status(200).json({
        status: 'success',
        message: 'Job details retrieved successfully',
        data: job
    });
};

const createJobListing = async (req, res) => {
    try {
        const userId = req.user?.id;

        // Check for draft job limit
        if (req.body.status === 'draft') {
            const maxDraftJobs = isNaN(parseInt(process.env.MAX_DRAFT_JOBS)) ? 20 : parseInt(process.env.MAX_DRAFT_JOBS);
            const draftJobsCount = await JobListing.count({
                where: { userId, status: 'draft' }
            });
            if (draftJobsCount >= maxDraftJobs) {
                return res.status(400).json({
                    message: `You have reached the maximum limit of ${maxDraftJobs} job drafts. Please delete or publish existing drafts before saving a new one.`
                });
            }
        }

        // Check for pending job limit (admins bypass this check, and drafts bypass this check)
        if (req.user?.role !== 'admin' && req.body.status !== 'draft') {
            const maxPendingJobs = isNaN(parseInt(process.env.MAX_PENDING_JOBS)) ? 10 : parseInt(process.env.MAX_PENDING_JOBS);
            const pendingJobsCount = await JobListing.count({
                where: { userId, status: 'pending review' }
            });
            if (pendingJobsCount >= maxPendingJobs) {
                return res.status(400).json({
                    message: "You have reached the maximum limit of job listings pending review. Please wait for the administrator to review your existing submissions before creating a new job."
                });
            }
        }


        const {
            company_name,
            title,

            emp_type,
            description,
            location,
            salary_min,
            salary_max,
            skills,
            experience,
            contact_email,
            apply,
            open_positions,
            company_logo,
            expires_at,
            status
        } = req.body;

        // Validation - bypass for drafts
        if (status !== 'draft') {
            const validationErrors = validateJobData(req.body);
            if (Object.keys(validationErrors).length > 0) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Validation failed',
                    errors: validationErrors
                });
            }
        }

        let uploadedLogoUrl = company_logo || '';
        if (company_logo && company_logo.startsWith('data:image/')) {
            try {
                const uploadResult = await cloudinary.uploader.upload(company_logo, {
                    folder: 'job_logos',
                });
                uploadedLogoUrl = uploadResult.secure_url;
            } catch (uploadError) {
                console.error('Failed to upload company logo to Cloudinary:', uploadError);
                throw new AppError('Failed to upload company logo to storage', 500);
            }
        }

        const jobData = {
            company_name: status === 'draft' ? (company_name || 'Not Specified') : company_name,
            title: status === 'draft' ? (title || 'Untitled Draft') : title,
            emp_type: emp_type || 'Full-Time',
            description: description || '',
            location: location || 'Phnom Penh, Cambodia',
            salary_min: salary_min ? parseFloat(salary_min) : null,
            salary_max: salary_max ? parseFloat(salary_max) : null,
            skills: Array.isArray(skills) ? skills : (skills ? [skills] : []),
            experience: experience || 'Not specified',
            contact_email: contact_email || '',
            apply: apply || '',
            source: 'Recruiter Platform',
            status: status || 'pending review', // Enforce ENUM: pending review, published, rejected
            open_positions: open_positions ? parseInt(open_positions) : 1,
            company_logo: uploadedLogoUrl,
            expires_at: expires_at ? new Date(expires_at) : null,
            hr_name: req.user?.fullName || req.user?.userName || 'Recruiter',
            userId: req.user?.id
        };

        const job = await JobListing.create(jobData);

        if (job.status === 'pending review') {
            try {
                const { admin_notifications, Users, courses, user_profiles } = require('../models');
                const isInstructor = req.user.role === 'user' && (
                    await courses.count({ where: { teacherId: req.user.id } }) > 0 ||
                    await user_profiles.count({ where: { userId: req.user.id, is_verified: true } }) > 0
                );
                const roleName = isInstructor ? 'instructor' : (req.user.role === 'admin' ? 'admin' : 'recruiter');

                const adminNotification = await admin_notifications.create({
                    title: "New Job Listing Submitted",
                    message: `A new job listing "${job.title}" at "${job.company_name}" has been submitted for review by ${roleName} ${req.user.fullName || req.user.userName || 'User'}.`,
                    is_read: false,
                    userId: req.user.id,
                    courseId: null
                });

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
                console.error("Failed to create/send admin notification for job creation:", notifErr.message);
            }
        }

        res.status(201).json({
            status: 'success',
            message: job.status === 'draft' ? 'Job draft saved successfully.' : 'Job opening created successfully, pending admin review.',
            data: job
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// GET /api/v1/jobs/me (Recruiter route for fetching their own jobs)
const getRecruiterJobs = async (req, res) => {
    const jobs = await JobListing.findAll({
        where: { userId: req.user.id },
        order: [['createdAt', 'DESC']]
    });

    res.status(200).json({
        status: 'success',
        message: 'Recruiter jobs retrieved successfully',
        data: jobs
    });
};

// DELETE /api/v1/jobs/:id (Recruiter route to delete their own job)
const deleteRecruiterJob = async (req, res) => {
    const { id } = req.params;

    const job = await JobListing.findOne({
        where: { id, userId: req.user.id }
    });

    if (!job) {
        throw new AppError('Job listing not found or unauthorized', 404);
    }

    await job.destroy();

    res.status(200).json({
        status: 'success',
        message: 'Job listing deleted successfully'
    });
};

// PATCH /api/v1/jobs/:id (Recruiter route to update their own job)
const updateRecruiterJob = async (req, res) => {
    try {
        const { id } = req.params;
        const job = await JobListing.findOne({
            where: { id, userId: req.user.id }
        });

        if (!job) {
            throw new AppError('Job listing not found or unauthorized', 404);
        }

        const {
            company_name,
            title,
            emp_type,
            description,
            location,
            salary_min,
            salary_max,
            skills,
            experience,
            contact_email,
            apply,
            open_positions,
            company_logo,
            expires_at,
            status
        } = req.body;

        // Upload logo if it's base64 data URL
        let uploadedLogoUrl = company_logo;
        if (company_logo && company_logo.startsWith('data:image/')) {
            try {
                const uploadResult = await cloudinary.uploader.upload(company_logo, {
                    folder: 'job_logos',
                });
                uploadedLogoUrl = uploadResult.secure_url;
            } catch (uploadError) {
                console.error('Failed to upload company logo to Cloudinary:', uploadError);
                throw new AppError('Failed to upload company logo to storage', 500);
            }
        }

        const targetStatus = status !== undefined ? status : (job.status === 'draft' ? 'draft' : 'pending review');

        // If transitioning from draft/other status to pending review, check the quota limit
        if (targetStatus === 'pending review' && job.status !== 'pending review' && req.user?.role !== 'admin') {
            const maxPendingJobs = isNaN(parseInt(process.env.MAX_PENDING_JOBS)) ? 10 : parseInt(process.env.MAX_PENDING_JOBS);
            const pendingJobsCount = await JobListing.count({
                where: { userId: req.user.id, status: 'pending review' }
            });
            if (pendingJobsCount >= maxPendingJobs) {
                return res.status(400).json({
                    message: "You have reached the maximum limit of job listings pending review. Please wait for the administrator to review your existing submissions before submitting this job."
                });
            }
        }

        // If transitioning from non-draft status to draft status, check the draft quota limit
        if (targetStatus === 'draft' && job.status !== 'draft') {
            const maxDraftJobs = isNaN(parseInt(process.env.MAX_DRAFT_JOBS)) ? 20 : parseInt(process.env.MAX_DRAFT_JOBS);
            const draftJobsCount = await JobListing.count({
                where: { userId: req.user.id, status: 'draft' }
            });
            if (draftJobsCount >= maxDraftJobs) {
                return res.status(400).json({
                    message: `You have reached the maximum limit of ${maxDraftJobs} job drafts. Please delete or publish existing drafts before saving this job as a draft.`
                });
            }
        }

        // Prepare updated data
        const updatedData = {
            company_name: company_name !== undefined 
                ? (targetStatus === 'draft' ? (company_name || 'Not Specified') : company_name) 
                : job.company_name,
            title: title !== undefined 
                ? (targetStatus === 'draft' ? (title || 'Untitled Draft') : title) 
                : job.title,
            emp_type: emp_type !== undefined ? emp_type : job.emp_type,
            description: description !== undefined ? description : job.description,
            location: location !== undefined ? location : job.location,
            salary_min: salary_min !== undefined ? (salary_min ? parseFloat(salary_min) : null) : job.salary_min,
            salary_max: salary_max !== undefined ? (salary_max ? parseFloat(salary_max) : null) : job.salary_max,
            skills: skills !== undefined ? (Array.isArray(skills) ? skills : (skills ? [skills] : [])) : job.skills,
            experience: experience !== undefined ? experience : job.experience,
            contact_email: contact_email !== undefined ? contact_email : job.contact_email,
            apply: apply !== undefined ? apply : job.apply,
            open_positions: open_positions !== undefined ? (open_positions ? parseInt(open_positions) : 1) : job.open_positions,
            company_logo: uploadedLogoUrl !== undefined ? uploadedLogoUrl : job.company_logo,
            expires_at: expires_at !== undefined ? (expires_at ? new Date(expires_at) : null) : job.expires_at,
            status: targetStatus
        };

        if (targetStatus !== 'draft') {
            const validationErrors = validateJobData(updatedData);
            if (Object.keys(validationErrors).length > 0) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Validation failed',
                    errors: validationErrors
                });
            }
        }

        await job.update(updatedData);

        if (job.status === 'pending review') {
            try {
                const { admin_notifications, Users, courses, user_profiles } = require('../models');
                const isInstructor = req.user.role === 'user' && (
                    await courses.count({ where: { teacherId: req.user.id } }) > 0 ||
                    await user_profiles.count({ where: { userId: req.user.id, is_verified: true } }) > 0
                );
                const roleName = isInstructor ? 'instructor' : (req.user.role === 'admin' ? 'admin' : 'recruiter');

                const adminNotification = await admin_notifications.create({
                    title: "Job Listing Updated",
                    message: `The job listing "${job.title}" at "${job.company_name}" has been updated and is pending review by ${roleName} ${req.user.fullName || req.user.userName || 'User'}.`,
                    is_read: false,
                    userId: req.user.id,
                    courseId: null
                });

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
                console.error("Failed to create/send admin notification for job update:", notifErr.message);
            }
        }

        res.status(200).json({
            status: 'success',
            message: targetStatus === 'draft' ? 'Job draft updated successfully.' : 'Job listing updated successfully, pending admin review.',
            data: job
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// POST /api/v1/jobs/:jobId/apply (Candidate route to apply)
const applyToJob = async (req, res) => {
    try {
        const { jobId } = req.params;
        const { fullName, email, phone, cv } = req.body;

        if (!fullName || !email || !phone || !cv) {
            throw new AppError('Full name, email, phone, and CV document are required', 400);
        }

        const job = await JobListing.findByPk(jobId);
        if (!job) {
            throw new AppError('Job listing not found', 404);
        }

        if (Number(job.userId) === Number(req.user.id)) {
            throw new AppError('You cannot apply to your own job listing', 400);
        }

        // Optional: Check if already applied
        const alreadyApplied = await JobApplication.findOne({
            where: { userId: req.user.id, jobId }
        });
        if (alreadyApplied) {
            throw new AppError('You have already applied for this job listing', 400);
        }

        let cvUrl = '';
        if (cv && cv.startsWith('data:application/pdf;base64,')) {
            try {
                // Decode base64 Data URL to binary Buffer
                const base64Data = cv.split(';base64,').pop();
                const buffer = Buffer.from(base64Data, 'base64');

                // Generate a unique filename and upload as image resource so it can be previewed inline
                const uniqueFilename = `cv_${req.user.id}_${jobId}_${Date.now()}`;
                const uploadResult = await uploadBufferImageToCloudinary(buffer, {
                    folder: 'job_applications_cv',
                    public_id: uniqueFilename,
                    resource_type: 'image'
                });
                cvUrl = uploadResult.secure_url;
            } catch (uploadError) {
                console.error('Failed to upload CV to Cloudinary:', uploadError);
                throw new AppError('Failed to upload CV document. Please try again.', 500);
            }
        } else {
            throw new AppError('Invalid CV file. Only PDF documents are allowed.', 400);
        }

        const application = await JobApplication.create({
            userId: req.user.id,
            jobId: parseInt(jobId),
            fullName,
            email,
            phone,
            cvUrl,
            status: 'Under Review'
        });

        // Increment applicants count
        await job.increment('applicants');

        // Notify recruiter
        if (job.userId) {
            try {
                const { admin_notifications, Users } = require('../models');
                const notification = await admin_notifications.create({
                    title: "New Job Application",
                    message: `${fullName || "Someone"} has applied to your job listing "${job.title}".`,
                    is_read: false,
                    userId: req.user.id,
                    courseId: null,
                    recipientId: job.userId
                });

                const recruiterUser = await Users.findByPk(job.userId);
                if (recruiterUser && recruiterUser.email) {
                    try {
                        const sendEmail = require('../utils/sendEmail');
                        const subject = `New Job Application for "${job.title}"`;
                        const html = `
                            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
                                <h2 style="color: #0f172a; margin-bottom: 16px; font-size: 20px;">New Job Application</h2>
                                <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                                    Hello ${recruiterUser.fullName || 'Recruiter'},
                                </p>
                                <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                                    A candidate named <strong>${fullName}</strong> has applied to your job listing <strong>"${job.title}"</strong>.
                                </p>
                                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                                <h3 style="color: #0f172a; font-size: 15px; margin-bottom: 8px;">Applicant Details:</h3>
                                <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #475569; margin-bottom: 24px;">
                                    <tr>
                                        <td style="padding: 6px 0; font-weight: bold; width: 120px;">Name:</td>
                                        <td style="padding: 6px 0;">${fullName}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 6px 0; font-weight: bold;">Email:</td>
                                        <td style="padding: 6px 0;">${email}</td>
                                    </tr>
                                    <tr>
                                        <td style="padding: 6px 0; font-weight: bold;">Phone:</td>
                                        <td style="padding: 6px 0;">${phone}</td>
                                    </tr>
                                </table>
                                <div style="text-align: center;">
                                    <a href="http://localhost:5173/recruiter/candidates?search=${encodeURIComponent(fullName)}" 
                                       style="display: inline-block; padding: 10px 24px; background-color: #f59e0b; color: #000000; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 14px;">
                                        View Application in Dashboard
                                    </a>
                                </div>
                            </div>
                        `;
                        sendEmail(recruiterUser.email, subject, html).catch((emailErr) => {
                            console.error("Failed to send recruiter notification email:", emailErr.message);
                        });
                    } catch (emailLoadErr) {
                        console.error("Failed to load email utility:", emailLoadErr.message);
                    }
                }

                const populatedNotification = await admin_notifications.findOne({
                    where: { id: notification.id },
                    include: [
                        {
                            model: Users,
                            as: "user",
                            attributes: { exclude: ["password"] }
                        }
                    ]
                });
                const { sendUserNotification } = require("../utils/socket");
                sendUserNotification(job.userId, populatedNotification);
            } catch (notifErr) {
                console.error("Failed to notify recruiter on job application:", notifErr.message);
            }
        }

        res.status(201).json({
            status: 'success',
            message: 'Application submitted successfully!',
            data: application
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// GET /api/v1/jobs/applications (Recruiter route to see candidates)
const getRecruiterJobApplications = async (req, res) => {
    try {
        const applications = await JobApplication.findAll({
            include: [
                {
                    model: JobListing,
                    as: 'job',
                    where: { userId: req.user.id },
                    attributes: ['id', 'title', 'company_name']
                },
                {
                    model: Users,
                    as: 'applicant',
                    attributes: ['id', 'fullName', 'email']
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.status(200).json({
            status: 'success',
            message: 'Candidate applications retrieved successfully',
            data: applications
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// PATCH /api/v1/jobs/applications/:id/status (Recruiter route to update status)
const updateApplicationStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const allowedStatuses = ['Under Review', 'Shortlisted', 'Interview', 'Offer Sent', 'Rejected'];
        if (!status || !allowedStatuses.includes(status)) {
            throw new AppError('Invalid status update value', 400);
        }

        // Find application but ensure it belongs to a job posted by the current recruiter
        const application = await JobApplication.findOne({
            where: { id },
            include: [
                {
                    model: JobListing,
                    as: 'job',
                    where: { userId: req.user.id }
                }
            ]
        });

        if (!application) {
            throw new AppError('Job application not found or unauthorized', 404);
        }

        await application.update({ status });

        res.status(200).json({
            status: 'success',
            message: `Application status updated to ${status}`,
            data: application
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// GET /api/v1/jobs/applied (Candidate route to fetch job IDs they have applied to)
const getAppliedJobIds = async (req, res) => {
    try {
        const applications = await JobApplication.findAll({
            where: { userId: req.user.id },
            attributes: ['jobId']
        });
        const appliedJobIds = applications.map(app => app.jobId);

        res.status(200).json({
            status: 'success',
            message: 'Applied job IDs retrieved successfully',
            data: appliedJobIds
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

// POST /api/v1/jobs/close-feedback (Recruiter route to record feedback when closing a job)
const createJobCloseFeedback = async (req, res) => {
    try {
        const { jobId, reason, satisfactionRating, missingQualifications, notes } = req.body;

        if (!reason) {
            throw new AppError('Closing reason is required', 400);
        }

        let jobTitle = null;
        if (jobId) {
            // Find the job to get its title
            const job = await JobListing.findOne({
                where: { id: jobId, userId: req.user.id }
            });
            if (job) {
                jobTitle = job.title;
            }
        }

        const feedback = await JobCloseFeedback.create({
            userId: req.user.id,
            jobId: jobId ? parseInt(jobId) : null,
            jobTitle,
            reason,
            satisfactionRating: satisfactionRating ? parseInt(satisfactionRating) : null,
            missingQualifications: missingQualifications || [],
            notes: notes || null
        });

        res.status(201).json({
            status: 'success',
            message: 'Feedback submitted successfully',
            data: feedback
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            status: 'error',
            message: error.message || 'Internal server error'
        });
    }
};

module.exports = {
    getJobListings,
    getJobListingById,
    createJobListing,
    getRecruiterJobs,
    deleteRecruiterJob,
    updateRecruiterJob,
    applyToJob,
    getRecruiterJobApplications,
    updateApplicationStatus,
    getAppliedJobIds,
    createJobCloseFeedback,
    validateJobData
};
