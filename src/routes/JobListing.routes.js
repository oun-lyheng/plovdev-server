const express = require('express');
const router = express.Router();
const { 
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
  createJobCloseFeedback
} = require('../controller/JobListing.controller');
const { authenticateToken } = require('../middlewares/authMiddleware');

// Recruiter Job Endpoints
router.get('/jobs/me', /* #swagger.tags = ['Job-board'] */ authenticateToken, getRecruiterJobs);
router.post('/jobs', /* #swagger.tags = ['Job-board'] */ authenticateToken, createJobListing);
router.patch('/jobs/:id', /* #swagger.tags = ['Job-board'] */ authenticateToken, updateRecruiterJob);
router.delete('/jobs/:id', /* #swagger.tags = ['Job-board'] */ authenticateToken, deleteRecruiterJob);
router.post('/jobs/close-feedback', /* #swagger.tags = ['Job-board'] */ authenticateToken, createJobCloseFeedback);

// Job Application Endpoints
router.post('/jobs/:jobId/apply', /* #swagger.tags = ['Job-applications'] */ authenticateToken, applyToJob);
router.get('/jobs/applications', /* #swagger.tags = ['Job-applications'] */ authenticateToken, getRecruiterJobApplications);
router.patch('/jobs/applications/:id/status', /* #swagger.tags = ['Job-applications'] */ authenticateToken, updateApplicationStatus);
router.get('/jobs/applied', /* #swagger.tags = ['Job-applications'] */ authenticateToken, getAppliedJobIds);

// Public Job Board Endpoints
router.get('/jobs', /* #swagger.tags = ['Job-board'] */ getJobListings);
router.get('/jobs/:id', /* #swagger.tags = ['Job-board'] */ getJobListingById);

module.exports = router;
