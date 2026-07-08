require('dotenv').config();
const db = require('../src/models');
const { uploadBufferImageToCloudinary } = require('../src/utils/uploadToCloudinary');
const https = require('https');
const path = require('path');

// Helper to download an image as a Buffer
function downloadImage(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`Status Code: ${res.statusCode}`));
      }
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks)));
      res.on('error', (err) => reject(err));
    }).on('error', (err) => reject(err));
  });
}

// Helper to check if a URL is valid (returns 200)
function checkUrlStatus(url) {
  return new Promise((resolve) => {
    https.get(url, (res) => {
      resolve(res.statusCode);
    }).on('error', () => {
      resolve(500);
    });
  });
}

async function runMigration() {
  console.log("=== Starting Course Thumbnail Migration (Option B) ===");
  try {
    const courses = await db.courses.findAll();
    console.log(`Checking ${courses.length} courses in database...\n`);

    for (const course of courses) {
      if (!course.thumbnailUrl) {
        console.log(`Course ID ${course.id} ("${course.title_en}"): No thumbnail defined. Skipping.`);
        continue;
      }

      const originalUrl = course.thumbnailUrl;
      console.log(`Course ID ${course.id} ("${course.title_en}"):`);
      console.log(`- Current URL: ${originalUrl}`);

      // 1. Check if the current URL works
      const currentStatus = await checkUrlStatus(originalUrl);
      if (currentStatus === 200) {
        // If it points to the old account, we still want to migrate it to the new active one
        if (!originalUrl.includes("dg4opfe6c")) {
          console.log(`- Thumbnail is active and already on the new account. Skipping.`);
          continue;
        }
        console.log(`- Thumbnail works but is hosted on the OLD account (dg4opfe6c). Initiating migration...`);
      } else {
        console.log(`- Thumbnail is broken (Status: ${currentStatus}) on the active account.`);
      }

      // 2. Identify old account URL to download from
      let downloadUrl = originalUrl;
      if (originalUrl.includes("der76dqut")) {
        downloadUrl = originalUrl.replace("der76dqut", "dg4opfe6c");
      }

      console.log(`- Attempting to download from old account: ${downloadUrl}`);
      let imageBuffer;
      try {
        imageBuffer = await downloadImage(downloadUrl);
        console.log(`- Successfully downloaded image from old account (${imageBuffer.length} bytes).`);
      } catch (err) {
        console.error(`- Failed to download from old account: ${err.message}`);
        console.log(`- Skipping migration for this course.`);
        continue;
      }

      // 3. Upload to the new active Cloudinary account (der76dqut)
      // Extract the filename portion of the public ID to preserve names
      let basePublicId = "thumbnail";
      if (course.thumbnailPublicId) {
        const parts = course.thumbnailPublicId.split('/');
        basePublicId = parts[parts.length - 1];
      } else {
        basePublicId = `course-${course.id}-${Date.now()}`;
      }

      console.log(`- Uploading to active Cloudinary account under public_id: plovdev/thumbnails/${basePublicId}...`);
      try {
        const uploadResult = await uploadBufferImageToCloudinary(imageBuffer, {
          folder: "plovdev/thumbnails",
          public_id: basePublicId,
          resource_type: "image",
        });

        const newUrl = uploadResult.secure_url;
        const newPublicId = uploadResult.public_id;

        console.log(`- Successfully uploaded! New URL: ${newUrl}`);

        // 4. Update the database record
        await course.update({
          thumbnailUrl: newUrl,
          thumbnailPublicId: newPublicId,
        });
        console.log(`- Database record updated successfully for Course ID ${course.id}.`);
      } catch (uploadErr) {
        console.error(`- Failed to upload to new Cloudinary account: ${uploadErr.message}`);
      }
      console.log("--------------------------------------------------");
    }

    console.log("\n=== Migration completed successfully! ===");
    process.exit(0);
  } catch (error) {
    console.error("Migration failed with error:", error);
    process.exit(1);
  }
}

runMigration();
