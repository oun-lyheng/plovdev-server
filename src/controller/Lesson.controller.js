const { lessons, sections, courses, enrollments } = require('../models');

const cloudinary = require('../config/cloudinary');
const { uploadVideoToCloudinary, deleteVideoAsset } = require('../utils/uploadToCloudinary');

// CREATE LESSON
const createLesson = async (req, res) => {
  try {
    const { sectionId } = req.params;
    const { title, is_free_preview = false, position } = req.body;
    const teacherId = req.user.id;

    if (!title) {
      return res.status(400).json({ message: 'Lesson title is required!' });
    }

    const section = await sections.findOne({ where: { id: sectionId,} });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    const course = await courses.findOne({
    where: req.user.role === 'admin'
      ? { id: section.courseId }
      : { id: section.courseId, teacherId }
    })
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    let videoUrl = req.body.videoUrl || null;
    let videoPublicId = req.body.videoPublicId || null;
    let duration_secs = req.body.duration_secs ? parseInt(req.body.duration_secs) : 0;

    if (req.file) {
      const fileData = req.file.path || req.file.buffer;
      const result = await uploadVideoToCloudinary(fileData, {
        folder: 'plovdev/videos',
        resource_type: 'video',
        transformation: [
          { quality: "auto:best" },      // Prioritizes text readability and visual fidelity
          { fetch_format: "auto" }       // Changes format automatically to whatever is fastest for the user's browser 
        ]
      });
      videoUrl = result.secure_url;
      videoPublicId = result.public_id;
      if (result.duration) {
        duration_secs = Math.round(result.duration);
      }
    }

    // parse position to integer
    const parsedPosition = position ? parseInt(position) : 0

    const lessonCount = await lessons.count({ where: { sectionId } });
    const newPosition = position !== undefined ? parsedPosition : lessonCount + 1;

    const lesson = await lessons.create({
      title,
      videoUrl,
      videoPublicId,
      duration_secs,
      is_free_preview: is_free_preview === 'true' || is_free_preview === true,
      position: newPosition,
      sectionId
    });

    const lessonWithSection = await lessons.findOne({
      where: { id: lesson.id },
      include: [{
        model: sections,
        as: 'section',
        include : [{
          model : courses , as : "course"
        }]
      }]
    });

    res.status(201).json({ message: 'Lesson created successfully!', lessons : lessonWithSection });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// UPDATE LESSON
const updateLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { title, is_free_preview, position } = req.body;
    const teacherId = req.user.id;

    if (title !== undefined && !title.trim()) {
      return res.status(400).json({ message: 'Lesson title cannot be empty!' });
    }

    const lesson = await lessons.findOne({ where: { id: lessonId } });
    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found!' });
    }

    const section = await sections.findOne({ where: { id: lesson.sectionId } });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    const course = await courses.findOne({
    where: req.user.role === 'admin'
      ? { id: section.courseId }
      : { id: section.courseId, teacherId }
  })
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    let videoUrl = req.body.videoUrl !== undefined ? req.body.videoUrl : lesson.videoUrl;
    let videoPublicId = req.body.videoPublicId !== undefined ? req.body.videoPublicId : lesson.videoPublicId;
    let duration_secs = req.body.duration_secs ? parseInt(req.body.duration_secs) : lesson.duration_secs;

    if (req.file) {
      if (lesson.videoPublicId) {
        await deleteVideoAsset(lesson.videoUrl, lesson.videoPublicId);
      }
      const fileData = req.file.path || req.file.buffer;
      const result = await uploadVideoToCloudinary(fileData, {
        folder: 'plovdev/videos',
        resource_type: 'video' ,
        transformation: [
          { quality: "auto:best" },      // Prioritizes text readability and visual fidelity
          { fetch_format: "auto" }       // Changes format automatically to whatever is fastest for the user's browser
       ]
      });
      videoUrl = result.secure_url;
      videoPublicId = result.public_id;
      if (result.duration) {
        duration_secs = Math.round(result.duration);
      }
    } else if (req.body.videoUrl && req.body.videoUrl !== lesson.videoUrl) {
      if (lesson.videoPublicId) {
        await deleteVideoAsset(lesson.videoUrl, lesson.videoPublicId);
      }
    }

    await lesson.update({
      title: title || lesson.title,
      videoUrl,
      videoPublicId,
      duration_secs,
      is_free_preview: is_free_preview !== undefined
        ? (is_free_preview === 'true' || is_free_preview === true)
        : lesson.is_free_preview,
      position: position ?? lesson.position
    });

    const lessonWithsection = await lessons.findOne({
      where: { id: lessonId },
      include: [
        {
          model: sections,
          as: "section",
          include: [
            { model: courses, as: "course" }
          ]
        }
      ]
    });

    res.json({ message: 'Lesson updated successfully!', lessonWithsection });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// DELETE LESSON
const deleteLesson = async (req, res) => {
  try {
    const { lessonId } = req.params;
    const teacherId = req.user.id;

    const lesson = await lessons.findOne({ where: { id: lessonId } });
    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found!' });
    }

    const section = await sections.findOne({ where: { id: lesson.sectionId } });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    const course = await courses.findOne({
      where: req.user.role === 'admin'
        ? { id: section.courseId }
        : { id: section.courseId, teacherId }
    })
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    if (lesson.videoPublicId) {
      await deleteVideoAsset(lesson.videoUrl, lesson.videoPublicId);
    }

    await lesson.destroy();

    res.json({ message: 'Lesson deleted successfully!' });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// GET LESSONS FOR A SECTION
const getLessons = async (req, res) => {
  try {
    const { sectionId } = req.params;

    const section = await sections.findOne({ where: { id: sectionId } });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    const allLessons = await lessons.findAll({
      where: { sectionId },
      order: [['position', 'ASC']],
      attributes: { exclude: ['videoUrl', 'videoPublicId'] }, 
      include: [{                                            
        model: sections,
        as: 'section',
        attributes: ['id', 'title']
      }]
    })

    res.json({ message: 'Lessons retrieved successfully!', lessons: allLessons });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// GET LESSON BY ID 
const getLessonById = async (req, res) => {
  try {
    const { sectionId, lessonId } = req.params;

    const section = await sections.findByPk(sectionId) ;
    if (!section) {
      return res.status(404).json({message : "section not found!"})
    }
    
    const lesson = await lessons.findOne({ where: { id: lessonId, sectionId : section.id } , include : [
      {model : sections , as : "section" ,  include : [
        {model : courses , as : "course"}
      ]}
    ]});

    if (!lesson) {
      return res.status(404).json({ message: 'Lesson not found!' });
    }

    // CHECK IF THE USER IS ENROLLED (Except if they are an admin or it is a free preview)
    if (req.user.role !== 'admin' && !lesson.is_free_preview) {
      const enrollment = await enrollments.findOne({
        where: { userId: req.user.id, courseId: section.courseId }
      });
      
      if (!enrollment) {
        return res.status(403).json({ message: 'Access denied! You are not enrolled in this course.' });
      }
    }

    res.json({ message: 'Lesson retrieved successfully!', lesson });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

module.exports = { 
    createLesson, 
    updateLesson,
    deleteLesson, 
    getLessons,
    getLessonById 
};