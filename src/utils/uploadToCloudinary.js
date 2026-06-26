const cloudinary = require("../config/cloudinary");
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const fs = require("fs");
const path = require("path");

function uploadBufferImageToCloudinary(buffer, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

// Helper to check if Backblaze B2 is configured with real credentials
function isB2Configured() {
  return !!(
    process.env.B2_KEY_ID &&
    process.env.B2_KEY_ID !== "YOUR_KEY_ID" &&
    process.env.B2_APPLICATION_KEY &&
    process.env.B2_APPLICATION_KEY !== "YOUR_APPLICATION_KEY" &&
    process.env.B2_BUCKET_NAME &&
    process.env.B2_REGION
  );
}

// Upload helper for Backblaze B2
async function uploadToB2(filePathOrBuffer, options = {}) {
  const s3 = new S3Client({
    endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
    credentials: {
      accessKeyId: process.env.B2_KEY_ID,
      secretAccessKey: process.env.B2_APPLICATION_KEY,
    },
    region: process.env.B2_REGION,
  });

  const timestamp = Date.now();
  const folder = options.folder ? `${options.folder}/` : "";
  const randomSuffix = Math.floor(Math.random() * 10000);
  const fileKey = `${folder}video-${timestamp}-${randomSuffix}.mp4`;

  console.log(`[B2 Upload] Uploading ${fileKey} to bucket ${process.env.B2_BUCKET_NAME}...`);
  
  const body = typeof filePathOrBuffer === 'string'
    ? fs.createReadStream(filePathOrBuffer)
    : filePathOrBuffer;

  await s3.send(new PutObjectCommand({
    Bucket: process.env.B2_BUCKET_NAME,
    Key: fileKey,
    Body: body,
    ContentType: "video/mp4",
    ACL: "public-read",
  }));

  // Clean up disk file if path was passed
  if (typeof filePathOrBuffer === 'string') {
    fs.unlink(filePathOrBuffer, (err) => {
      if (err) console.error("Failed to delete temp B2 upload file:", filePathOrBuffer, err);
    });
  }

  const host = process.env.B2_CDN_URL 
    ? process.env.B2_CDN_URL.replace(/\/$/, "") 
    : `https://${process.env.B2_BUCKET_NAME}.s3.${process.env.B2_REGION}.backblazeb2.com`;

  const secure_url = `${host}/${fileKey}`;
  console.log(`[B2 Upload] Success! File available at: ${secure_url}`);

  return {
    secure_url,
    public_id: fileKey,
    duration: 0, // Fallback duration
  };
}

// Inner helper to upload to Cloudinary (contains the sync-to-async fallback retry)
function uploadToCloudinaryInner(filePathOrBuffer, options = {}) {
  return new Promise((resolve, reject) => {
    const isPath = typeof filePathOrBuffer === 'string';
    let filePath = '';
    let shouldCleanup = true;

    if (isPath) {
      filePath = filePathOrBuffer;
    } else {
      // Create a unique temporary file path inside the workspace
      const tempDir = path.join(__dirname, "../../temp_uploads");
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }
      filePath = path.join(tempDir, `video-${Date.now()}-${Math.floor(Math.random() * 10000)}.mp4`);
    }

    const startUpload = () => {
      const fileSize = isPath ? fs.statSync(filePath).size : filePathOrBuffer.length;
      const useChunked = fileSize >= 20 * 1024 * 1024; // 20 MB threshold
      
      const uploadCallback = (uploadErr, result) => {
        if (uploadErr) {
          // Check if this error is a General Error (500)
          const isGeneralError = uploadErr.http_code === 500 || 
                                (uploadErr.message && uploadErr.message.toLowerCase().includes("general error"));
          
          if (isGeneralError) {
            console.warn(`[Cloudinary Upload] Synchronous video upload failed with General Error. Retrying asynchronously...`);
            
            // Generate a unique public_id if not present
            const customPublicId = options.public_id || `video-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
            const asyncOptions = {
              ...options,
              public_id: customPublicId,
              resource_type: "video",
              async: true
            };
            
            const asyncCallback = (asyncErr, asyncResult) => {
              // Clean up temp file
              if (shouldCleanup) {
                fs.unlink(filePath, (unlinkErr) => {
                  if (unlinkErr) console.error("Failed to delete temp file:", filePath, unlinkErr);
                });
              }
              
              if (asyncErr) {
                console.error("[Cloudinary Upload] Async fallback retry failed:", asyncErr);
                return reject(asyncErr);
              }
              
              // Construct secure_url manually for the caller
              const cloudName = cloudinary.config().cloud_name;
              const finalPublicId = asyncResult.public_id || (options.folder ? `${options.folder}/${customPublicId}` : customPublicId);
              
              asyncResult.secure_url = `https://res.cloudinary.com/${cloudName}/video/upload/${finalPublicId}.mp4`;
              asyncResult.duration = 0; // fallback duration
              
              console.log("[Cloudinary Upload] Async fallback retry succeeded! Generated URL:", asyncResult.secure_url);
              resolve(asyncResult);
            };
            
            if (useChunked) {
              cloudinary.uploader.upload_large(
                filePath,
                { ...asyncOptions, chunk_size: 6000000 },
                asyncCallback
              );
            } else {
              cloudinary.uploader.upload(
                filePath,
                asyncOptions,
                asyncCallback
              );
            }
            return;
          }
          
          // Clean up temp file on other failures
          if (shouldCleanup) {
            fs.unlink(filePath, (unlinkErr) => {
              if (unlinkErr) console.error("Failed to delete temp file:", filePath, unlinkErr);
            });
          }
          console.error(`[Cloudinary Upload] upload ${useChunked ? 'upload_large' : 'upload'} raw error:`, uploadErr);
          return reject(uploadErr);
        }
        
        // Clean up temp file on success
        if (shouldCleanup) {
          fs.unlink(filePath, (unlinkErr) => {
            if (unlinkErr) console.error("Failed to delete temp file:", filePath, unlinkErr);
          });
        }
        resolve(result);
      };

      // 3. Upload using the appropriate method
      if (useChunked) {
        cloudinary.uploader.upload_large(
          filePath,
          { ...options, resource_type: "video", chunk_size: 6000000 },
          uploadCallback
        );
      } else {
        cloudinary.uploader.upload(
          filePath,
          { ...options, resource_type: "video" },
          uploadCallback
        );
      }
    };

    if (isPath) {
      startUpload();
    } else {
      // Write the buffer to the temporary file
      fs.writeFile(filePath, filePathOrBuffer, (err) => {
        if (err) return reject(err);
        startUpload();
      });
    }
  });
}

// Balancer entry point
function uploadVideoToCloudinary(filePathOrBuffer, options = {}) {
  let fileSize = 0;
  if (typeof filePathOrBuffer === 'string') {
    fileSize = fs.statSync(filePathOrBuffer).size;
  } else {
    fileSize = filePathOrBuffer.length;
  }
  const B2_THRESHOLD = 15 * 1024 * 1024; // 15 MB threshold for routing to B2

  if (fileSize >= B2_THRESHOLD && isB2Configured()) {
    console.log(`[Video Balancer] File size (${(fileSize / (1024 * 1024)).toFixed(2)} MB) >= 15 MB and B2 is configured. Routing to Backblaze B2...`);
    return uploadToB2(filePathOrBuffer, options);
  }

  console.log(`[Video Balancer] Routing upload to Cloudinary (Size: ${(fileSize / (1024 * 1024)).toFixed(2)} MB)...`);
  return uploadToCloudinaryInner(filePathOrBuffer, options);
}

async function deleteFromB2(fileKey) {
  if (!isB2Configured()) {
    console.warn("[B2 Delete] B2 is not configured. Skipping deletion of key:", fileKey);
    return;
  }
  try {
    const s3 = new S3Client({
      endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
      credentials: {
        accessKeyId: process.env.B2_KEY_ID,
        secretAccessKey: process.env.B2_APPLICATION_KEY,
      },
      region: process.env.B2_REGION,
    });
    console.log(`[B2 Delete] Deleting key ${fileKey} from bucket ${process.env.B2_BUCKET_NAME}...`);
    await s3.send(new DeleteObjectCommand({
      Bucket: process.env.B2_BUCKET_NAME,
      Key: fileKey,
    }));
    console.log("[B2 Delete] Succeeded!");
  } catch (error) {
    console.error("[B2 Delete] Failed:", error.message);
  }
}

async function deleteVideoAsset(videoUrl, videoPublicId) {
  if (!videoPublicId) return;

  const isB2 = (videoUrl && videoUrl.includes("backblazeb2")) || (videoPublicId && videoPublicId.endsWith(".mp4"));

  if (isB2) {
    console.log(`[Video Asset Cleanup] Deleting from B2: ${videoPublicId}`);
    await deleteFromB2(videoPublicId);
  } else {
    console.log(`[Video Asset Cleanup] Deleting from Cloudinary: ${videoPublicId}`);
    try {
      await cloudinary.uploader.destroy(videoPublicId, { resource_type: "video" });
    } catch (err) {
      console.error("[Video Asset Cleanup] Cloudinary delete failed:", err.message);
    }
  }
}

module.exports = {
  uploadBufferImageToCloudinary,
  uploadVideoToCloudinary,
  deleteFromB2,
  deleteVideoAsset
};