const { S3Client, PutBucketCorsCommand } = require("@aws-sdk/client-s3");
require("dotenv").config();

if (
  !process.env.B2_KEY_ID ||
  !process.env.B2_APPLICATION_KEY ||
  !process.env.B2_BUCKET_NAME ||
  !process.env.B2_REGION
) {
  console.error("Error: Backblaze B2 environment variables are not fully configured in your .env file.");
  process.exit(1);
}

const s3 = new S3Client({
  endpoint: `https://s3.${process.env.B2_REGION}.backblazeb2.com`,
  credentials: {
    accessKeyId: process.env.B2_KEY_ID,
    secretAccessKey: process.env.B2_APPLICATION_KEY,
  },
  region: process.env.B2_REGION,
});

async function run() {
  console.log(`Configuring CORS on B2 bucket: ${process.env.B2_BUCKET_NAME}...`);
  try {
    const command = new PutBucketCorsCommand({
      Bucket: process.env.B2_BUCKET_NAME,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedHeaders: ["*"],
            AllowedMethods: ["PUT", "POST", "GET", "HEAD", "DELETE"],
            AllowedOrigins: ["*"], // Allows local testing (http://localhost:5174, http://localhost:5173) and production frontend
            ExposeHeaders: ["ETag"],
            MaxAgeSeconds: 3600,
          }
        ]
      }
    });

    const response = await s3.send(command);
    console.log("SUCCESS! CORS configuration applied successfully to your Backblaze B2 bucket.");
  } catch (error) {
    console.error("Failed to apply CORS configuration:", error.message);
  }
}

run();
