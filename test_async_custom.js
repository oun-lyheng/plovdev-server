require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

function api_sign_request(params_to_sign, api_secret) {
    const sorted_params = Object.keys(params_to_sign)
        .sort()
        .map(key => `${key}=${params_to_sign[key]}`)
        .join("&");
    return crypto
        .createHash("sha1")
        .update(sorted_params + api_secret)
        .digest("hex");
}

async function testAsyncCustom() {
    const cloudName = process.env.CLOUDINARY_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    
    const smallVideoPath = path.join(__dirname, '../video test/Shakira, Burna Boy - Dai Dai (Official Video) - Shakira (1080p, h264).mp4');
    if (!fs.existsSync(smallVideoPath)) {
        console.error("Test video not found");
        return;
    }
    const buffer = fs.readFileSync(smallVideoPath);
    const blob = new Blob([buffer], { type: 'video/mp4' });

    const timestamp = Math.round(new Date().getTime() / 1000);
    const folder = "plovdev/test_pings";
    const customPublicId = `shakira_async_${Date.now()}`;
    
    const paramsToSign = {
        folder,
        timestamp,
        public_id: customPublicId,
        async: "true"
    };
    
    const signature = api_sign_request(paramsToSign, apiSecret);

    const form = new FormData();
    form.append('file', blob, 'video.mp4');
    form.append('folder', folder);
    form.append('public_id', customPublicId);
    form.append('async', "true");
    form.append('timestamp', timestamp.toString());
    form.append('api_key', apiKey);
    form.append('signature', signature);

    try {
        console.log("Uploading with async: true and custom public_id:", customPublicId);
        const response = await fetch(
            `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
            {
                method: 'POST',
                body: form
            }
        );

        console.log("Upload response status:", response.status);
        const result = await response.json();
        console.log("Upload response body:", result);

        const predictedUrl = `https://res.cloudinary.com/${cloudName}/video/upload/${folder}/${customPublicId}.mp4`;
        console.log("\nPredicted URL:", predictedUrl);

        console.log("\nWaiting 10 seconds for Cloudinary to process the video in the background...");
        await new Promise(resolve => setTimeout(resolve, 10000));

        console.log("Checking if predicted URL is accessible...");
        const checkRes = await fetch(predictedUrl, { method: "HEAD" });
        console.log("Check HTTP Status:", checkRes.status);
        if (checkRes.status === 200) {
            console.log("SUCCESS! The video is accessible at the predicted URL!");
        } else {
            console.log("FAIL. Status was:", checkRes.status);
        }
    } catch (err) {
        console.error("Error:", err.message);
    }
}

testAsyncCustom();
