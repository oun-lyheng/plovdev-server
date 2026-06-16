const { Certificate, courses, Users, user_profiles, course_progress } = require('../models');
const AppError = require('../utils/appError');
const { v4: uuidv4 } = require('uuid');

// ─────────────────────────────────────────────────────────────────────────────
//  CERTIFICATES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Retrieve all certificates earned by the authenticated user.
 * Each certificate includes course details (title, thumbnail) and
 * the teacher's basic info for display on the certificate card.
 *
 * @route  GET /api/v1/certificates/me
 * @access Private (authenticated users only)
 *
 * @param {Object} req - Express request. Uses `req.user.id` from JWT payload.
 * @param {Object} res - Express response. Returns an array of certificate records.
 */
const getMyCertificates = async (req, res) => {
  // 1. Extract the authenticated user's ID from the decoded JWT token
  const userId = req.user.id;

  // Auto-generate certificates for completed courses if not already present
  try {
    const completedProgresses = await course_progress.findAll({
      where: { userId, is_completed: true }
    });

    for (const progress of completedProgresses) {
      const existingCert = await Certificate.findOne({
        where: { userId, courseId: progress.courseId }
      });
      if (!existingCert) {
        await Certificate.create({
          verification_id: uuidv4(),
          issued_at: progress.complete_at || progress.updatedAt || new Date(),
          userId,
          courseId: progress.courseId
        });
      }
    }
  } catch (err) {
    console.error("Failed to auto-generate certificates on fetch:", err.message);
  }

  // 2. Fetch all certificates belonging to this user, enriched with:
  //    - The course they completed (title + thumbnail for the certificate card)
  //    - The teacher who created that course (name displayed on certificate)
  const certificates = await Certificate.findAll({
    where: { userId },
    include: [
      {
        model: courses,
        as: 'course',
        // Fields needed to render the certificate card on the "My Learning → Certificate" tab
        attributes: ['id', 'title_en', 'description', 'thumbnailUrl', 'total_duration_secs'],
        include: [
          {
            // Include the course instructor's info — shown as "Instructor: <name>" on cert
            model: Users,
            as: 'teacher',
            attributes: ['id', 'fullName', 'userName'],
            include: [
              {
                // Include teacher's profile for their avatar/profile picture
                model: user_profiles,
                as: 'userProfile',
                attributes: ['profileUrl']
              }
            ]
          }
        ]
      }
    ],
    // Most recently issued certificates appear first (newest earned = top of the list)
    order: [['issued_at', 'DESC']]
  });

  // 3. Return the list of certificates with enriched data
  return res.status(200).json({
    status: 'success',
    message: 'Certificates retrieved successfully.',
    data: certificates
  });
};

/**
 * Publicly verify a certificate using its unique verification ID.
 * Used when someone scans/clicks the certificate's verification link.
 * No authentication required — this is a public endpoint.
 *
 * @route  GET /api/v1/certificates/:verificationId
 * @access Public
 *
 * @param {Object} req - Express request. Expects `verificationId` (UUID) in route params.
 * @param {Object} res - Express response. Returns the certificate with student + course data.
 */
const verifyCertificate = async (req, res) => {
  // 1. Extract the verification UUID from the route parameter
  const { verificationId } = req.params;

  // 2. Look up the certificate by its unique verification ID
  //    Include the certificate owner (student) and the course they completed
  const certificate = await Certificate.findOne({
    where: { verification_id: verificationId },
    include: [
      {
        // Show who earned this certificate (student's public profile info)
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
        // Show what course the certificate was awarded for
        model: courses,
        as: 'course',
        attributes: ['id', 'title_en', 'description', 'total_duration_secs'],
        include: [
          {
            // Show the teacher/instructor of the course on the verification page
            model: Users,
            as: 'teacher',
            attributes: ['id', 'fullName', 'userName']
          }
        ]
      }
    ]
  });

  // 3. If no certificate matches the verification ID, return a 404 error
  if (!certificate) {
    throw new AppError('Invalid verification code. Certificate not found.', 404);
  }

  // 4. Return the fully verified certificate data
  return res.status(200).json({
    status: 'success',
    message: 'Certificate verified successfully.',
    data: certificate
  });
};

module.exports = {
  getMyCertificates,
  verifyCertificate
};