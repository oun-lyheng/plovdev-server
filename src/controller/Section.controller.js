const { sections, lessons, courses, Quiz, QuizQuestion } = require('../models');
const cloudinary = require("../config/cloudinary")
// CREATE SECTION FOR COURSE
const createSection = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { title, position } = req.body;
    const teacherId = req.user.id;

    if (!title) {
      return res.status(400).json({ message: 'Section title is required!' });
    }

    const course = await courses.findOne({ where: { id: courseId, teacherId } });
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    const sectionCount = await sections.count({ where: { courseId } });
    const newPosition = position ?? sectionCount + 1;

    const section = await sections.create({ title, position: newPosition, courseId });

    const sectionWithCourse = await sections.findOne({
      where: { id: section.id },
      include: [{
        model: courses,
        as: 'course',
        attributes: ['id', 'title_en'] 
      },
      {
        model : lessons , as : "lessons" , attributes : {exclude: ["createdAt" , "updatedAt"]}
      }
    ]
    });

    res.status(201).json({ message: 'Section created successfully!' , section : sectionWithCourse });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// UPDATE SECTION
const updateSection = async (req, res) => {
  try {
    const { courseId, sectionId } = req.params;
    const { title, position } = req.body;
    const teacherId = req.user.id;

    const course = await courses.findOne({ where: { id: courseId, teacherId } });
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    const section = await sections.findOne({ where: { id: sectionId, courseId } });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    await section.update({
      title: title ?? section.title,
      position: position ?? section.position
    });

    const sectionWithCourse = await sections.findOne({
    where: { id: section.id },
    include: [{
        model: courses,
        as: 'course',
        attributes: ['id', 'title_en']
      }]
    });

    res.json({ message: 'Section updated successfully!', sectionWithCourse });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};


// DELETE SECTION AND ITS LESSONS
const deleteSection = async (req, res) => {
  try {
    const { courseId, sectionId } = req.params;
    const teacherId = req.user.id;

    const course = await courses.findOne({
        where: req.user.role === 'admin'
          ? { id: courseId }
          : { id: courseId, teacherId }
      })
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    const section = await sections.findOne({ where: { id: sectionId, courseId } });
    if (!section) {
      return res.status(404).json({ message: 'Section not found!' });
    }

    // DELETE LESSON VIDEOS FROM CLOUDINARY/B2 FIRST
    const { deleteVideoAsset } = require("../utils/uploadToCloudinary");
    const lessonList = await lessons.findAll({ where: { sectionId } })
    for (let lesson of lessonList) {
      if (lesson.videoPublicId) {
        await deleteVideoAsset(lesson.videoUrl, lesson.videoPublicId);
      }
    }

    // THEN DELETE LESSONS AND SECTION
    await lessons.destroy({ where: { sectionId } })
    await section.destroy()

    res.json({ message: 'Section and its lessons deleted successfully!' });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

// GET ALL SECTIONS WITH LESSONS (AND OPTIONAL SECTION QUIZ) FOR A COURSE
const getSections = async (req, res) => {
  try {
    const { courseId } = req.params;

    // 1. Verify the course exists
    const course = await courses.findByPk(courseId);
    if (!course) {
      return res.status(404).json({ message: 'Course not found!' });
    }

    // 2. Fetch all sections with:
    //    - lessons (sorted by position) — for the sidebar lesson list
    //    - quiz (if this section has one) — for the sidebar "Take Quiz" item
    //      NOTE: correct_answer and explanation are excluded so students can't cheat
    const allSections = await sections.findAll({
      where: { courseId },
      order: [
        ['position', 'ASC'],
        [{ model: lessons, as: 'lessons' }, 'position', 'ASC']
      ],
      include: [
        {
          model: lessons,
          as: 'lessons',
          attributes: ['id', 'title', 'duration_secs', 'is_free_preview', 'position']
        },
        {
          // Include the quiz for this section (if one exists)
          // sectionId = null means it is the final course quiz — not shown here
          model: Quiz,
          as: 'quiz',
          required: false, // LEFT JOIN — sections without a quiz still appear
          attributes: ['id', 'title'],
          include: [
            {
              model: QuizQuestion,
              as: 'questions',
              // SECURITY: exclude correct_answer and explanation — students must not see these
              // before submitting. They are only used server-side during grading.
              attributes: ['id', 'question', 'options', 'position'],
              order: [['position', 'ASC']]
            }
          ]
        }
      ]
    });

    // 3. Return sections with lessons and quiz data
    res.json({ message: 'Sections retrieved successfully!', sections: allSections });
  } catch (error) {
    res.status(500).json({ messageError: error.message });
  }
};

module.exports = {
  createSection,
  updateSection,
  deleteSection,
  getSections
}