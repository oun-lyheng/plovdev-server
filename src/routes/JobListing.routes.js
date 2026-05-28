const express = require('express');
const router = express.Router();
const { getJobListings, getJobListingById } = require('../controller/JobListing.controller');

// Public Job Board Endpoints
router.get('/jobs', /* #swagger.tags = ['Job-board'] */ getJobListings);
router.get('/jobs/:id', /* #swagger.tags = ['Job-board'] */ getJobListingById);

module.exports = router;
