const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const s3 = new S3Client({
  endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY,
  },
  region: process.env.B2_REGION,
});

const getPresignedUploadUrl = async (req, res) => {
  try {
    const { filename, contentType } = req.body;
    if (!filename || !contentType) {
      return res.status(400).json({ message: "Filename and contentType are required!" });
    }

    if (
      !process.env.B2_KEY_ID ||
      !process.env.B2_APPLICATION_KEY ||
      !process.env.B2_BUCKET_NAME ||
      !process.env.B2_REGION
    ) {
      return res.status(500).json({ message: "Backblaze B2 is not fully configured on the server." });
    }

    const fileExtension = filename.split(".").pop();
    const uniqueKey = `plovdev/videos/video-${Date.now()}-${Math.floor(Math.random() * 10000)}.${fileExtension}`;

    const command = new PutObjectCommand({
      Bucket: process.env.B2_BUCKET_NAME,
      Key: uniqueKey,
      ContentType: contentType,
      ACL: "public-read",
    });

    // Expiry: 15 minutes (900 seconds)
    const presignedUrl = await getSignedUrl(s3, command, { expiresIn: 900 });

    const host = process.env.B2_CDN_URL
      ? process.env.B2_CDN_URL.replace(/\/$/, "")
      : `https://${process.env.B2_BUCKET_NAME}.s3.${process.env.B2_REGION}.backblazeb2.com`;

    const finalFileUrl = `${host}/${uniqueKey}`;

    res.status(200).json({
      status: "success",
      data: {
        uploadUrl: presignedUrl,
        fileUrl: finalFileUrl,
        fileKey: uniqueKey,
      },
    });
  } catch (error) {
    console.error("[UploadController] Failed to generate presigned URL:", error);
    res.status(500).json({ message: "Failed to generate upload URL: " + error.message });
  }
};

module.exports = {
  getPresignedUploadUrl,
};
