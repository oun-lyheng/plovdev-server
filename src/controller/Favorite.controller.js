const { Wishlist, FavoriteJob, courses, JobListing, Users, categories, enrollments } = require('../models');
const AppError = require('../utils/appError');

// ─────────────────────────────────────────────────────────────────────────────
//  FAVORITE COURSES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Toggle favorite (wishlist) status of a course for the authenticated user.
 * If the course is already in the wishlist → removes it (unfavorite).
 * If not → adds it (favorite).
 *
 * @route  PATCH /api/v1/favorites/courses/:courseId
 * @access Private (authenticated users only)
 *
 * @param {Object} req - Express request. Expects `courseId` in route params.
 * @param {Object} res - Express response.
 */
const toggleFavoriteCourse = async (req, res) => {
  // 1. Extract the authenticated user's ID from the JWT token payload
  const userId = req.user.id;

  // 2. Extract the target course ID from the route parameter
  const { courseId } = req.params;

  // 3. Verify the course actually exists in the database
  const course = await courses.findByPk(courseId);
  if (!course) {
    throw new AppError('Course not found', 404);
  }

  // 4. Check whether this course is already in the user's wishlist
  const existing = await Wishlist.findOne({ where: { userId, courseId } });

  // 5a. If already favorited — destroy the record (unfavorite)
  if (existing) {
    await existing.destroy();
    return res.status(200).json({
      status: 'success',
      message: 'Course removed from favorites',
      isFavorite: false
    });
  }

  // 5b. If not yet favorited — create a new wishlist entry
  await Wishlist.create({ userId, courseId });
  return res.status(201).json({
    status: 'success',
    message: 'Course added to favorites',
    isFavorite: true
  });
};

/**
 * Retrieve all favorited courses for the authenticated user,
 * including teacher info, categories, and enrollment status per course.
 *
 * @route  GET /api/v1/favorites/courses
 * @access Private (authenticated users only)
 *
 * @param {Object} req - Express request. Uses `req.user.id` from JWT.
 * @param {Object} res - Express response. Returns list of wishlist items.
 */
const getFavoriteCourses = async (req, res) => {
  // 1. Get the authenticated user's ID
  const userId = req.user.id;

  // 2. Fetch all wishlist records for this user, joined with course details
  //    including the course's teacher (author) and its categories
  const wishlistItems = await Wishlist.findAll({
    where: { userId },
    include: [
      {
        model: courses,
        as: 'course',
        include: [
          {
            // Include the course creator's basic info
            model: Users,
            as: 'teacher',
            attributes: ['id', 'fullName', 'userName']
          },
          {
            // Include the categories this course belongs to, skip junction fields
            model: categories,
            as: 'category',
            attributes: ['id', 'name', 'iconUrl'],
            through: { attributes: [] }
          }
        ]
      }
    ],
    // Most recently favorited courses appear first
    order: [['createdAt', 'DESC']]
  });

  // 3. For each wishlist item, check if the user is also enrolled in that course
  //    and attach `isEnrolled` boolean to the course object
  const favoriteCourses = [];
  for (const item of wishlistItems) {
    const itemJson = item.toJSON();

    if (itemJson.course) {
      // Query the enrollments table for a matching userId + courseId record
      const enrolled = await enrollments.findOne({
        where: { userId, courseId: itemJson.course.id }
      });

      // Attach enrollment flag so frontend can show "Enrolled" badge if needed
      itemJson.course.isEnrolled = !!enrolled;
    }

    favoriteCourses.push(itemJson);
  }

  // 4. Return the enriched list of favorited courses
  return res.status(200).json({
    status: 'success',
    message: 'Favorite courses retrieved successfully',
    data: favoriteCourses
  });
};

// ─────────────────────────────────────────────────────────────────────────────
//  FAVORITE JOBS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Toggle favorite status of a published job listing for the authenticated user.
 * If already favorited → removes it.
 * If not → adds it.
 *
 * Only published jobs can be favorited — pending/rejected listings are blocked.
 *
 * @route  PATCH /api/v1/favorites/jobs/:jobId
 * @access Private (authenticated users only)
 *
 * @param {Object} req - Express request. Expects `jobId` in route params.
 * @param {Object} res - Express response.
 */
const toggleFavoriteJob = async (req, res) => {
  // 1. Extract the authenticated user's ID
  const userId = req.user.id;

  // 2. Extract the target job listing ID from the route parameter
  const { jobId } = req.params;

  // 3. Verify the job listing exists in the database
  const job = await JobListing.findByPk(jobId);
  if (!job) {
    throw new AppError('Job listing not found', 404);
  }

  // 4. Enforce business rule: only published jobs can be saved as favorites
  //    Students should never interact with pending-review or rejected listings
  if (job.status !== 'published') {
    throw new AppError('You can only favorite published job listings', 400);
  }

  // 5. Check whether this job is already in the user's favorites
  const existing = await FavoriteJob.findOne({ where: { userId, jobId } });

  // 6a. If already favorited — destroy the record (unfavorite)
  if (existing) {
    await existing.destroy();
    return res.status(200).json({
      status: 'success',
      message: 'Job removed from favorites',
      isFavorite: false
    });
  }

  // 6b. If not yet favorited — create a new FavoriteJob entry
  await FavoriteJob.create({ userId, jobId });
  return res.status(201).json({
    status: 'success',
    message: 'Job added to favorites',
    isFavorite: true
  });
};

/**
 * Retrieve all favorited job listings for the authenticated user.
 * Only returns favorites where the underlying job is still published,
 * so stale (rejected/unpublished) favorites are filtered out safely.
 *
 * @route  GET /api/v1/favorites/jobs
 * @access Private (authenticated users only)
 *
 * @param {Object} req - Express request. Uses `req.user.id` from JWT.
 * @param {Object} res - Express response. Returns list of favorited job listings.
 */
const getFavoriteJobs = async (req, res) => {
  // 1. Get the authenticated user's ID
  const userId = req.user.id;

  // 2. Fetch all FavoriteJob records for this user, joined with the full job listing
  //    Filter the included job to only return currently published listings —
  //    this prevents showing jobs that were published when favorited but later rejected
  const favoriteJobs = await FavoriteJob.findAll({
    where: { userId },
    include: [
      {
        model: JobListing,
        as: 'job',
        // Only surface job listings that are currently live/published
        where: { status: 'published' },
        // If the associated job was removed or unpublished, exclude the favorite row entirely
        required: true
      }
    ],
    // Most recently saved jobs appear first
    order: [['createdAt', 'DESC']]
  });

  // 3. Return the filtered list of favorited published jobs
  return res.status(200).json({
    status: 'success',
    message: 'Favorite jobs retrieved successfully',
    data: favoriteJobs
  });
};

module.exports = {
  toggleFavoriteCourse,
  getFavoriteCourses,
  toggleFavoriteJob,
  getFavoriteJobs
};
