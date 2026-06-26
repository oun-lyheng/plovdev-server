const cloudinary = require("../config/cloudinary");

/**
 * Controller to generate a secure signature for direct client-side Cloudinary uploads.
 * Signs parameters such as timestamp and folder destination to prevent unauthorized uploads.
 */
const getUploadSignature = async (req, res) => {
  try {
    const { folder = "plovdev/uploads" } = req.query;
    
    const timestamp = Math.round(new Date().getTime() / 1000);
    
    // Parameters that must be signed. The client must submit the exact same parameters.
    const paramsToSign = {
      timestamp,
      folder
    };
    
    // Generate the SHA-1 signature using Cloudinary's SDK
    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET
    );
    
    return res.json({
      signature,
      timestamp,
      folder,
      apiKey: process.env.CLOUDINARY_API_KEY,
      cloudName: process.env.CLOUDINARY_NAME
    });
  } catch (error) {
    return res.status(500).json({ messageError: error.message });
  }
};

module.exports = {
  getUploadSignature
};
