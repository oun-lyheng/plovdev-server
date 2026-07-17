const { Review, courses, Users, user_profiles } = require("../models");

// Helper to update course stats (avgRating & totalReview)
const updateCourseStats = async (courseId) => {
  const allReviews = await Review.findAll({ where: { courseId } });
  const totalReview = allReviews.length;
  let avgRating = 0.0;
  if (totalReview > 0) {
    const sum = allReviews.reduce((acc, r) => acc + r.rating, 0);
    avgRating = parseFloat((sum / totalReview).toFixed(2));
  }
  await courses.update(
    { avgRating, totalReview },
    { where: { id: courseId } }
  );
};

// Helper to format a review object to match the frontend expected structure
const formatReview = (review) => {
  const plainReview = review.get({ plain: true });
  return {
    ...plainReview,
    name: plainReview.user?.fullName || "Anonymous Student",
    comment: plainReview.body || "",
    profileUrl: plainReview.user?.userProfile?.profileUrl || null
  };
};

// CREATE A REVIEW
const createReview = async (req, res) => {
  try {
    const { courseId } = req.params;
    const userId = req.user.id;
    const { rating, body, comment } = req.body;
    
    const reviewBody = body !== undefined ? body : comment;

    // Validate inputs
    if (rating === undefined || rating === null) {
      return res.status(400).json({ message: "Rating is required" });
    }
    const ratingNum = parseInt(rating, 10);
    if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return res.status(400).json({ message: "Rating must be an integer between 1 and 5" });
    }

    // Check if course exists
    const course = await courses.findByPk(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }



    // Create the review
    const review = await Review.create({
      rating: ratingNum,
      body: reviewBody || "",
      userId,
      courseId
    });

    // Update course rating metrics
    await updateCourseStats(courseId);

    // Fetch review with user details for response
    const completeReview = await Review.findByPk(review.id, {
      include: [
        {
          model: Users,
          as: "user",
          attributes: ["id", "fullName", "userName"],
          include: [
            {
              model: user_profiles,
              as: "userProfile",
              attributes: ["profileUrl"]
            }
          ]
        }
      ]
    });

    // Notify course teacher about the new review
    if (course.teacherId && String(course.teacherId) !== String(userId)) {
      try {
        const { admin_notifications } = require("../models");
        const student = await Users.findByPk(userId, { attributes: ["id", "fullName", "userName"] });
        const studentName = student ? student.fullName || student.userName || "A student" : "A student";
        const stars = "★".repeat(ratingNum) + "☆".repeat(5 - ratingNum);

        const notification = await admin_notifications.create({
          title: "New Course Review",
          message: `${studentName} left a ${ratingNum}-star review on "${course.title_en || course.title_kh || "your course"}" ${stars}`,
          is_read: false,
          userId,
          courseId,
          recipientId: course.teacherId
        });

        const populatedNotification = await admin_notifications.findOne({
          where: { id: notification.id },
          include: [{ model: Users, as: "user", attributes: { exclude: ["password"] } }]
        });

        const { sendUserNotification } = require("../utils/socket");
        sendUserNotification(course.teacherId, populatedNotification);
      } catch (notifErr) {
        console.error("Failed to send review notification:", notifErr.message);
      }
    }

    // Return the formatted review object directly
    res.status(201).json(formatReview(completeReview));
  } catch (error) {
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

// UPDATE A REVIEW
const updateReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user.id;
    const { rating, body, comment } = req.body;
    
    const reviewBody = body !== undefined ? body : comment;

    const review = await Review.findByPk(reviewId);
    if (!review) {
      return res.status(404).json({ message: "Review not found" });
    }

    // Ensure user owns the review
    if (review.userId !== userId) {
      return res.status(403).json({ message: "You are not authorized to update this review" });
    }

    // Validate rating if provided
    let ratingNum = review.rating;
    if (rating !== undefined && rating !== null) {
      ratingNum = parseInt(rating, 10);
      if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        return res.status(400).json({ message: "Rating must be an integer between 1 and 5" });
      }
    }

    // Update review fields
    await review.update({
      rating: ratingNum,
      body: reviewBody !== undefined ? reviewBody : review.body
    });

    // Update course rating metrics
    await updateCourseStats(review.courseId);

    // Fetch review with user details for response
    const completeReview = await Review.findByPk(review.id, {
      include: [
        {
          model: Users,
          as: "user",
          attributes: ["id", "fullName", "userName"],
          include: [
            {
              model: user_profiles,
              as: "userProfile",
              attributes: ["profileUrl"]
            }
          ]
        }
      ]
    });

    res.json(formatReview(completeReview));
  } catch (error) {
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

// DELETE A REVIEW
const deleteReview = async (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    const review = await Review.findByPk(reviewId);
    if (!review) {
      return res.status(404).json({ message: "Review not found" });
    }

    // Ensure user owns the review OR is an admin
    if (review.userId !== userId && userRole !== "admin") {
      return res.status(403).json({ message: "You are not authorized to delete this review" });
    }

    const courseId = review.courseId;

    // Delete review
    await review.destroy();

    // Update course rating metrics
    await updateCourseStats(courseId);

    res.json({ message: "Review deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

// GET COURSE REVIEWS
const getCourseReviews = async (req, res) => {
  try {
    const { courseId } = req.params;

    // Check if course exists
    const course = await courses.findByPk(courseId);
    if (!course) {
      return res.status(404).json({ message: "Course not found" });
    }

    const reviews = await Review.findAll({
      where: { courseId },
      order: [["createdAt", "DESC"]],
      include: [
        {
          model: Users,
          as: "user",
          attributes: ["id", "fullName", "userName"],
          include: [
            {
              model: user_profiles,
              as: "userProfile",
              attributes: ["profileUrl"]
            }
          ]
        }
      ]
    });

    // Return the reviews array directly
    const formattedReviews = reviews.map(formatReview);
    res.json(formattedReviews);
  } catch (error) {
    res.status(500).json({ message: "Internal server error", error: error.message });
  }
};

module.exports = {
  createReview,
  updateReview,
  deleteReview,
  getCourseReviews
};
