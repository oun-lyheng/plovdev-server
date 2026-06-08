const cloudinary = require("../config/cloudinary");

function uploadBufferImageToCloudinary(buffer, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

const { Readable } = require("stream");

function uploadVideoToCloudinary(buffer, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_large_stream(
      { ...options, resource_type: "video", chunk_size: 6000000 },
      (err, result) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
    
    const readable = new Readable();
    readable._read = () => {};
    readable.push(buffer);
    readable.push(null);
    readable.pipe(stream);
  });
}


module.exports = {
  uploadBufferImageToCloudinary,
  uploadVideoToCloudinary
};