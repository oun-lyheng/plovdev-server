require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { finished } = require('stream/promises');
const { lessons } = require('../src/models');
const { uploadVideoToCloudinary } = require('../src/utils/uploadToCloudinary');
const cloudinary = require('../src/config/cloudinary');

async function migrate() {
  console.log("Starting video migration from Cloudinary to Backblaze B2...");

  // Find all lessons with a videoUrl pointing to Cloudinary
  const lessonsToMigrate = await lessons.findAll({
    where: {
      videoUrl: {
        [require('sequelize').Op.like]: '%cloudinary.com%'
      }
    }
  });

  console.log(`Found ${lessonsToMigrate.length} lesson(s) with video URLs hosted on Cloudinary.`);

  const tempDir = path.join(__dirname, '../temp_uploads');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  for (let i = 0; i < lessonsToMigrate.length; i++) {
    const lesson = lessonsToMigrate[i];
    const oldUrl = lesson.videoUrl;
    const oldPublicId = lesson.videoPublicId;
    console.log(`\n[${i + 1}/${lessonsToMigrate.length}] Migrating lesson: "${lesson.title}" (ID: ${lesson.id})`);
    console.log(`Old URL: ${oldUrl}`);

    const tempFilePath = path.join(tempDir, `migrate-${lesson.id}-${Date.now()}.mp4`);

    try {
      // 1. Download the video file from Cloudinary
      console.log(`Downloading video from Cloudinary...`);
      const response = await fetch(oldUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch video: ${response.statusText}`);
      }

      const fileStream = fs.createWriteStream(tempFilePath);
      await finished(Readable.fromWeb(response.body).pipe(fileStream));
      console.log(`Downloaded to temporary path: ${tempFilePath}`);

      // 2. Upload the video to Backblaze B2
      console.log(`Uploading video to Backblaze B2...`);
      const b2Result = await uploadVideoToCloudinary(tempFilePath, {
        folder: 'plovdev/videos'
      });

      console.log(`Uploaded to B2. New URL: ${b2Result.secure_url}`);

      // 3. Update the database record
      await lesson.update({
        videoUrl: b2Result.secure_url,
        videoPublicId: b2Result.public_id
      });
      console.log(`Database updated for lesson ID: ${lesson.id}`);

      // 4. Delete the old video from Cloudinary
      if (oldPublicId) {
        console.log(`Deleting old video asset from Cloudinary: ${oldPublicId}`);
        try {
          await cloudinary.uploader.destroy(oldPublicId, { resource_type: "video" });
          console.log(`Deleted successfully from Cloudinary.`);
        } catch (destroyErr) {
          console.error(`Warning: Failed to delete old Cloudinary asset: ${destroyErr.message}`);
        }
      }

    } catch (error) {
      console.error(`Error migrating lesson ID ${lesson.id}:`, error.message);
    } finally {
      // Clean up the temp file if it still exists
      if (fs.existsSync(tempFilePath)) {
        try {
          fs.unlinkSync(tempFilePath);
          console.log(`Cleaned up temp file: ${tempFilePath}`);
        } catch (unlinkErr) {
          console.error(`Failed to clean up temp file: ${unlinkErr.message}`);
        }
      }
    }
  }

  console.log("\nMigration process completed.");
  process.exit(0);
}

migrate().catch((err) => {
  console.error("Migration failed with fatal error:", err);
  process.exit(1);
});
