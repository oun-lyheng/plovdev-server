const multer = require('multer');
const fs = require('fs');
const path = require('path');

const storage = multer.memoryStorage(); // store file in memory as buffer (for small profile/thumbnail images)

// Store video files on disk to prevent V8 out-of-memory errors
const videoDiskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../../temp_uploads');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// UPLOAD IMAGE TO PROFILE
const uploadToProfile = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024  // 5MB 
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Only image files allowed!'), false)
    }
  }
})

// UPLOAD IMAGE TO THUMBNAIL
const uploadToThumbnail = multer({  
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024  // 5MB 
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('Only image files allowed!'), false)
    }
  }
})

// UPLOAD VIDEO
const uploadToVideo = multer({
  storage: videoDiskStorage,
  limits: {
    fileSize: 500 * 1024 * 1024  // 500MB 
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) {
      cb(null, true)
    } else {
      cb(new Error('Only video files allowed!'), false)
    }
  }
})

// UPLOAD COURSE BUNDLE (thumbnail + multiple lesson videos in a single request)
// Used by the async course creation endpoint POST /courses/async-create
const VIDEO_FIELD_LIMIT = 30; // support up to 30 lesson videos per course
const videoFields = Array.from({ length: VIDEO_FIELD_LIMIT }, (_, i) => ({
  name: `video_${i}`,
  maxCount: 1,
}));

const uploadCourseBundle = multer({
  storage: videoDiskStorage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB per file
    files: VIDEO_FIELD_LIMIT + 1, // videos + 1 thumbnail
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === "thumbnail") {
      if (file.mimetype.startsWith("image/")) return cb(null, true);
      return cb(new Error("Thumbnail must be an image file!"), false);
    }
    if (file.fieldname.startsWith("video_")) {
      if (file.mimetype.startsWith("video/")) return cb(null, true);
      return cb(new Error("Lesson files must be video files!"), false);
    }
    cb(new Error(`Unexpected field: ${file.fieldname}`), false);
  },
}).fields([{ name: "thumbnail", maxCount: 1 }, ...videoFields]);

module.exports = {
  uploadToProfile,
  uploadToThumbnail,  
  uploadToVideo,
  uploadCourseBundle,
}