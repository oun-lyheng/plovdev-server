const { Op } = require("sequelize");
const cloudinary = require("../config/cloudinary");
const { Users, OtpCode, user_profiles, TeacherPayout, courses, enrollments, payments, course_progress, LessonProgress, Certificate, sections, lessons, sequelize } = require("../models");
const AppError = require("../utils/appError");
const {
  uploadBufferImageToCloudinary,
} = require("../utils/uploadToCloudinary");

const createUserProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    if (!userId) {
      return res.status(400).json({ message: "User ID is not found!" });
    }

    const { bio, yearsExp, payoutAccount, commissionRate = 0.4 , github_url} = req.body;

    const existingProfile = await user_profiles.findOne({
      where: { userId },
    });

    if (existingProfile) {
      return res
        .status(400)
        .json({ message: "User profile already exists for this user!" });
    }

    // UPLOAD PROFILE PICTURE TO CLOUDINARY
    let profileUrl = null;
    let profilePublicId = null;
    if (req.file) {
      const result = await uploadBufferImageToCloudinary(req.file.buffer, {
        folder: "plovdev/profiles",
        resource_type: "image",
        format: "webp",
        transformation: [
          { width: 150, height: 150, crop: "fill", gravity: "face" },
          { quality: "auto" }
        ]
      });
      profileUrl = result.secure_url;
      profilePublicId = result.public_id;
    }

    await user_profiles.create({
      profileUrl,
      profilePublicId,
      bio,
      yearsExp,
      payoutAccount,
      commissionRate,
      github_url,
      userId,
    });

    const userProfile = await user_profiles.findOne({
      where: { userId },
      include: [
        {
          model: Users,
          as: "user",
          attributes: ["id", "userName", "email", "gender", "is_verified"],
        },
      ],
    });

    res.status(201).json({
      message: "User profile created successfully!",
      userProfile,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const getProfileWithStats = async (userId) => {
  const userProfile = await user_profiles.findOne({
    where: { userId },
    include: [
      {
        model: Users,
        as: "user",
        attributes: ["id", "fullName", "userName", "email", "gender", "phoneNumber", "is_verified", "createdAt"],
      },
    ],
  });

  if (!userProfile) return null;

  const teacherCourses = await courses.findAll({ where: { teacherId: userId } });
  const courseIds = teacherCourses.map(c => c.id);
  let totalStudents = 0;
  let avgRating = 0.00;
  if (courseIds.length > 0) {
    totalStudents = await enrollments.count({
      where: { courseId: { [Op.in]: courseIds } },
      distinct: true,
      col: 'userId'
    });
    const ratingSum = teacherCourses.reduce((acc, c) => acc + parseFloat(c.avgRating || 0), 0);
    const ratedCoursesCount = teacherCourses.filter(c => parseFloat(c.avgRating || 0) > 0).length;
    avgRating = ratedCoursesCount > 0 ? parseFloat((ratingSum / ratedCoursesCount).toFixed(1)) : 0.00;
  }
  const totalCourses = teacherCourses.filter(c => (c.status || "").toLowerCase() !== 'draft').length;
  const totalCertificates = await Certificate.count({ where: { userId } });

  const result = userProfile.toJSON();
  result.stats = {
    totalStudents,
    totalCourses,
    totalCertificates,
    avgRating
  };

  return result;
};

// UPDATE User PROFILE
const updateUserProfile = async (req, res) => {
  try {
    const userId = req.user.id;
    const { fullName, userName, gender, phoneNumber, bio, yearsExp, payoutAccount, github_url, recruiter_setup_completed, removeProfileImage } = req.body;

    // 1. Fetch and update the user's name if provided
    const user = await Users.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found!" });
    }

    if (userName !== undefined) {
      const trimmedUsername = userName.trim();
      if (!trimmedUsername) {
        return res.status(400).json({ message: "Username is required." });
      }
      if (trimmedUsername.length > 50) {
        return res.status(400).json({ message: "Username cannot exceed 50 characters." });
      }
      if (!/^[a-zA-Z0-9_-]+$/.test(trimmedUsername)) {
        return res.status(400).json({ message: "Username can only contain letters, numbers, underscores, and hyphens." });
      }
      if (trimmedUsername !== user.userName) {
        // Check if username is already taken by another user
        const existingUser = await Users.findOne({
          where: { userName: trimmedUsername, id: { [Op.ne]: userId } }
        });
        if (existingUser) {
          return res.status(400).json({ message: "This username is already taken. Please try another one." });
        }
        await user.update({ userName: trimmedUsername });
      }
    }

    if (fullName !== undefined) {
      const trimmedName = fullName.trim();
      if (!trimmedName) {
        return res.status(400).json({ message: "Full Name is required." });
      }
      if (!/^[a-zA-Z\s]+$/.test(trimmedName)) {
        return res.status(400).json({ message: "Full Name can only contain letters and spaces." });
      }
      await user.update({ fullName: trimmedName });
    }

    if (gender !== undefined) {
      await user.update({ gender });
    }

    if (phoneNumber !== undefined) {
      const trimmedPhone = phoneNumber.trim();
      if (trimmedPhone !== "") {
        if (!/^\+?[0-9\s\-()]+$/.test(trimmedPhone)) {
          return res.status(400).json({ message: "Phone number can only contain numbers, spaces, dashes, parentheses, and +." });
        }
        const digitCount = trimmedPhone.replace(/\D/g, "").length;
        if (digitCount < 9 || digitCount > 15) {
          return res.status(400).json({ message: "Phone number must contain between 9 and 15 digits." });
        }
        await user.update({ phoneNumber: trimmedPhone });
      } else {
        await user.update({ phoneNumber: null });
      }
    }

    // 2. Fetch or create user profile
    let userProfile = await user_profiles.findOne({
      where: { userId },
    });
    
    if (!userProfile) {
      userProfile = await user_profiles.create({
        userId,
        commissionRate: 0.40
      });
    }

    // 3. HANDLE PROFILE IMAGE UPDATE
    let profileUrl = userProfile.profileUrl;
    let profilePublicId = userProfile.profilePublicId;

    if (req.file) {
      // DELETE OLD IMAGE FROM CLOUDINARY FIRST
      if (userProfile.profilePublicId) {
        await cloudinary.uploader.destroy(userProfile.profilePublicId);
      }

      // UPLOAD NEW IMAGE
      const result = await uploadBufferImageToCloudinary(req.file.buffer, {
        folder: "plovdev/profiles",
        resource_type: "image",
        format: "webp",
        transformation: [
          { width: 500, height: 500, crop: "fill", gravity: "face" },
          { quality: "auto" }
        ]
      });
      profileUrl = result.secure_url;
      profilePublicId = result.public_id;
    } else if (removeProfileImage === 'true' || removeProfileImage === true) {
      if (userProfile.profilePublicId) {
        await cloudinary.uploader.destroy(userProfile.profilePublicId);
      }
      profileUrl = null;
      profilePublicId = null;
    }

    // Parse boolean value for recruiter_setup_completed (handles string 'true' / 'false' from multipart/form-data FormData)
    let setupCompleted = userProfile.recruiter_setup_completed;
    if (recruiter_setup_completed !== undefined) {
      if (recruiter_setup_completed === 'true' || recruiter_setup_completed === true) {
        setupCompleted = true;
      } else if (recruiter_setup_completed === 'false' || recruiter_setup_completed === false) {
        setupCompleted = false;
      }
    }

    if (bio !== undefined) {
      if (bio.length > 300) {
        return res.status(400).json({ message: "Bio cannot exceed 300 characters." });
      }
    }

    // 4. UPDATE PROFILE
    await userProfile.update({
      bio: bio !== undefined ? bio : userProfile.bio,
      yearsExp: yearsExp !== undefined ? parseInt(yearsExp) : userProfile.yearsExp,
      payoutAccount: payoutAccount !== undefined ? payoutAccount : userProfile.payoutAccount,
      profileUrl,
      profilePublicId,
      github_url: github_url !== undefined ? github_url : userProfile.github_url,
      recruiter_setup_completed: setupCompleted
    });

    // 5. Fetch updated profile with populated user details and stats
    const updatedProfile = await getProfileWithStats(userId);

    res.json({
      message: "User profile updated successfully!",
      userProfile: updatedProfile,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// GET User PROFILE
const getUserProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    let userProfile = await getProfileWithStats(userId);

    if (!userProfile) {
      // Create a default profile on-the-fly to prevent frontend 404 blank setting pages
      await user_profiles.create({
        userId,
        commissionRate: 0.40
      });

      userProfile = await getProfileWithStats(userId);
    }

    res.json({
      message: "User profile retrieved successfully!",
      userProfile,
    });
  } catch (error) {
    res.status(500).json({ message: "Internal server error" });
  }
};

const getUserProfileById = async (req, res) => {
  try {
    const { userId } = req.params;

    const userProfile = await user_profiles.findOne({
      where: { userId },
    });

    if (!userProfile) {
      return res.status(404).json({ message: "User profile not found!" });
    }

    res.json({
      message: "User profile retrieved successfully!",
      userProfile,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

const deactivateInstructor = async (req, res) => {
  try {
    const userId = req.user.id;
    if (!userId) {
      return res.status(400).json({ message: "User ID not found!" });
    }

    const profile = await user_profiles.findOne({ where: { userId } });
    if (profile) {
      await profile.update({
        is_verified: false,
        accountNumber: null,
        accountName: null,
        payoutAccount: null,
        khqr_url: null,
        khqr_publicId: null,
      });
    }

    res.json({ message: "Instructor status deactivated successfully." });
  } catch (error) {
    res.status(500).json({ message: error.message || "Internal server error" });
  }
};

module.exports = {
  createProfile: createUserProfile,
  updateUserProfile,
  getUserProfile,
  getUserProfileById,
  deactivateInstructor
};
