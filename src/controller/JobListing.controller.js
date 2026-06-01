const { Op } = require('sequelize');
const { JobListing } = require('../models');
const AppError = require('../utils/appError');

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

module.exports = {
    getJobListings,
    getJobListingById
};
