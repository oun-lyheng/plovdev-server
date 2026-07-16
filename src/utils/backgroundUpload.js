const { UploadJob, courses, lessons } = require("../models");
const { uploadBufferImageToCloudinary, uploadVideoToCloudinary } = require("./uploadToCloudinary");
const cloudinary = require("../config/cloudinary");

/**
 * Emits a Socket.IO progress event to the teacher's personal room.
 * The frontend listens to "upload-progress" events in AuthContext / UploadNotification.
 */
function emitProgress(io, userId, payload) {
  if (io) {
    io.to(`teacher-${userId}`).emit("upload-progress", payload);
  }
}

/**
 * processUploadJob
 *
 * Runs AFTER the HTTP response has been sent (called via setImmediate).
 * Uploads thumbnail and lesson videos sequentially.
 * If any video upload fails, the thumbnail is rolled back (deleted from Cloudinary).
 *
 * @param {string}  jobId     - UploadJob primary key
 * @param {number}  userId    - Teacher's user ID
 * @param {number}  courseId  - Created course's DB id
 * @param {Buffer|null} thumbnailBuffer - Raw thumbnail file buffer (or null)
 * @param {Array}   videoTasks - [{ lessonId, buffer, title }] in upload order
 * @param {object}  io        - Socket.IO server instance (req.io)
 */
async function processUploadJob(jobId, userId, courseId, thumbnailBuffer, videoTasks, io, submitForReview = true) {
  const totalSteps = (thumbnailBuffer ? 1 : 0) + videoTasks.length;
  let completedSteps = 0;
  let uploadedThumbnailPublicId = null;
  const uploadedVideos = [];

  const updateJob = async (status, progress, message) => {
    try {
      await UploadJob.update(
        { status, progress, message },
        { where: { id: jobId } }
      );
    } catch (e) {
      console.error("[BackgroundUpload] Failed to update UploadJob:", e.message);
    }
    emitProgress(io, userId, { jobId, courseId, status, progress, message });
  };

  try {
    await updateJob("processing", 0, "Starting upload...");

    // ── STEP 1: Upload Thumbnail ──────────────────────────────────────────────
    if (thumbnailBuffer) {
      await updateJob("processing", 5, "Uploading course thumbnail...");
      try {
        const result = await uploadBufferImageToCloudinary(thumbnailBuffer, {
          folder: "plovdev/thumbnails",
          resource_type: "image",
          format: "webp",
          transformation: [
            { width: 800, crop: "scale" },
            { quality: "auto" },
          ],
        });

        uploadedThumbnailPublicId = result.public_id;

        await courses.update(
          { thumbnailUrl: result.secure_url, thumbnailPublicId: result.public_id },
          { where: { id: courseId } }
        );

        completedSteps += 1;
        const progress = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 90) + 5 : 50;
        await updateJob("processing", progress, "Thumbnail uploaded. Processing videos...");
      } catch (thumbErr) {
        console.error("[BackgroundUpload] Thumbnail upload failed:", thumbErr.message);
        await updateJob("failed", 0, `Thumbnail upload failed: ${thumbErr.message}`);
        // No videos uploaded yet — nothing to roll back
        return;
      }
    }

    // ── STEP 2: Upload Videos sequentially ───────────────────────────────────
    for (let i = 0; i < videoTasks.length; i++) {
      const task = videoTasks[i];
      const stepLabel = `Uploading video for "${task.title}" (${i + 1}/${videoTasks.length})...`;
      const progressBefore = totalSteps > 0
        ? Math.round(((completedSteps) / totalSteps) * 90) + 5
        : 50;
      await updateJob("processing", progressBefore, stepLabel);

      try {
        const result = await uploadVideoToCloudinary(task.filePath, {
          folder: "plovdev/videos",
          resource_type: "video",
          eager: [
            { streaming_profile: "auto", format: "m3u8" }
          ],
          eager_async: true
        });

        await lessons.update(
          {
            videoUrl: result.secure_url,
            videoPublicId: result.public_id,
            duration_secs: Math.round(result.duration || task.duration_secs || 0),
          },
          { where: { id: task.lessonId } }
        );

        // Track successfully uploaded video asset for cleanup if a subsequent task fails
        uploadedVideos.push({ lessonId: task.lessonId, url: result.secure_url, publicId: result.public_id });

        completedSteps += 1;
        const progressAfter = totalSteps > 0
          ? Math.round((completedSteps / totalSteps) * 90) + 5
          : 90;
        await updateJob("processing", Math.min(progressAfter, 95), `Video uploaded: "${task.title}"`);
      } catch (videoErr) {
        console.error(`[BackgroundUpload] Video upload failed for lesson ${task.lessonId}:`, videoErr.message);

        // Clean up remaining un-uploaded video files from local disk to prevent leaks
        const fs = require("fs");
        for (let j = i; j < videoTasks.length; j++) {
          const remainingTask = videoTasks[j];
          if (remainingTask.filePath && fs.existsSync(remainingTask.filePath)) {
            try {
              fs.unlinkSync(remainingTask.filePath);
              console.log(`[BackgroundUpload] Cleaned up aborted temp video file: ${remainingTask.filePath}`);
            } catch (unlinkErr) {
              console.error(`[BackgroundUpload] Failed to delete aborted temp video file ${remainingTask.filePath}:`, unlinkErr.message);
            }
          }
        }

        // ── ROLLBACK: Delete thumbnail from Cloudinary if it was uploaded ───
        if (uploadedThumbnailPublicId) {
          try {
            await cloudinary.uploader.destroy(uploadedThumbnailPublicId);
            await courses.update(
              { thumbnailUrl: null, thumbnailPublicId: null },
              { where: { id: courseId } }
            );
            console.log("[BackgroundUpload] Thumbnail rolled back successfully.");
          } catch (rollbackErr) {
            console.error("[BackgroundUpload] Thumbnail rollback failed:", rollbackErr.message);
          }
        }

        // ── ROLLBACK: Delete all successfully uploaded videos from Cloudinary/B2 to prevent leakage ───
        const { deleteVideoAsset } = require("./uploadToCloudinary");
        for (const uploadedVideo of uploadedVideos) {
          try {
            await deleteVideoAsset(uploadedVideo.url, uploadedVideo.publicId);
            console.log(`[BackgroundUpload] Rolled back video asset: ${uploadedVideo.publicId}`);
            
            // Also reset DB fields so database doesn't point to deleted files
            await lessons.update(
              { videoUrl: null, videoPublicId: null, duration_secs: 0 },
              { where: { id: uploadedVideo.lessonId } }
            );
          } catch (rollbackVideoErr) {
            console.error(`[BackgroundUpload] Video asset rollback failed for ${uploadedVideo.publicId}:`, rollbackVideoErr.message);
          }
        }

        const errMsg = `Video upload failed for "${task.title}": ${videoErr.message}. Previously uploaded assets have been rolled back.`;
        await updateJob("failed", 0, errMsg);
        return; // Stop processing remaining videos
      }
    }

    // ── STEP 3: All done — handle status & admin emails ─────────────────────
    if (submitForReview) {
      try {
        await courses.update(
          { status: "pending review" },
          { where: { id: courseId } }
        );
      } catch (submitErr) {
        console.error("[BackgroundUpload] Auto-submit status update failed:", submitErr.message);
        // Don't fail the whole job — files uploaded fine, just flag the issue
      }

      // Set job to done first so that the user UI finishes immediately!
      await updateJob("done", 100, "All files uploaded! Course submitted for admin review.");
      console.log(`[BackgroundUpload] Job ${jobId} completed for course ${courseId}.`);

      // Send admin notification emails in the background
      try {
        const fs = require("fs");
        const path = require("path");
        const settingsPath = path.join(__dirname, "../config/adminSettings.json");
        let emailNewCourse = true;
        try {
          if (fs.existsSync(settingsPath)) {
            const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
            emailNewCourse = settings.emailNewCourse !== false;
          }
        } catch (e) { /* default true */ }

        if (emailNewCourse) {
          const { Users } = require("../models");
          const sendEmail = require("./sendEmail");
          const { getAdminCourseSubmissionNotificationEmail } = require("./emailTemplates");

          const admins = await Users.findAll({ where: { role: "admin" } });
          const teacher = await Users.findByPk(userId);
          const course = await courses.findByPk(courseId);

          for (const admin of admins) {
            if (admin.email) {
              try {
                await sendEmail(
                  admin.email,
                  "PlovDev Admin - New Course Submitted for Review",
                  getAdminCourseSubmissionNotificationEmail(admin.fullName, teacher.fullName, course.title_en)
                );
              } catch (mailErr) {
                console.error("[BackgroundUpload] Failed to send admin email:", mailErr.message);
              }
            }
          }
        }
      } catch (emailErr) {
        console.error("[BackgroundUpload] Failed to send admin review notifications:", emailErr.message);
      }
    } else {
      // Set job to done first so that the user UI finishes immediately!
      await updateJob("done", 100, "All files uploaded! Course saved as draft.");
      console.log(`[BackgroundUpload] Job ${jobId} completed for course ${courseId} as draft.`);
    }

  } catch (unexpectedErr) {
    console.error("[BackgroundUpload] Unexpected error:", unexpectedErr.message);
    await updateJob("failed", 0, `Unexpected error: ${unexpectedErr.message}`);
  }
}

module.exports = { processUploadJob };
