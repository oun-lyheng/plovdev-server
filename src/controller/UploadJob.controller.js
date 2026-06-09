const { UploadJob } = require("../models");

/**
 * GET /api/v1/upload-jobs/:jobId
 * Returns the current status of an async upload job.
 * Used by the frontend as a fallback poll when Socket.IO is unavailable.
 */
const getJobStatus = async (req, res) => {
  try {
    const { jobId } = req.params;
    const userId = req.user.id;

    const job = await UploadJob.findOne({
      where: { id: jobId, userId },
    });

    if (!job) {
      return res.status(404).json({ message: "Upload job not found" });
    }

    res.json({
      jobId: job.id,
      courseId: job.courseId,
      status: job.status,
      progress: job.progress,
      message: job.message,
    });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

module.exports = { getJobStatus };
