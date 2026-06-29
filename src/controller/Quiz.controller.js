const { Quiz, QuizQuestion, QuizAttempt, Certificate, course_progress , courses, sections } = require('../models');
const AppError = require('../utils/appError');
const { v4: uuidv4 } = require('uuid');

// Create a Quiz
const createQuiz = async (req, res) => {
  const { courseId } = req.params;
  const { title, sectionId } = req.body;

  if (!title) {
    throw new AppError('Quiz title is required!', 400);
  }

  const quiz = await Quiz.create({
    title,
    courseId,
    sectionId: sectionId || null, // null indicates a final course assessment quiz
  });

  // Create Then Fetch Pattern
  const newQuiz = await Quiz.findOne({
    where: { id: quiz.id },
    include : [
      {
        model : sections , as : "section"
      }
    ]
  });

  res.status(201).json({
    message: 'Quiz created successfully',
    data: newQuiz,
  });
};

// Add Questions to Quiz
const addQuestions = async (req, res) => {
  const { quizId } = req.params;
  const { questions } = req.body;
  const teacherId = req.user.id

  if (!questions || !Array.isArray(questions) || questions.length === 0) {
    throw new AppError('An array of questions is required!', 400);
  }

  const quiz = await Quiz.findByPk(quizId);
  if (!quiz) {
    throw new AppError('Quiz not found!', 404);
  }

  const course = await courses.findByPk(quiz.courseId) ;
  if (!course) {
    throw new AppError("Course not found!", 400)
  }
  
  if (req.user.role !== 'admin' && course.teacherId !== teacherId) {
    throw new AppError("You do not have permission to add questions to this course", 403)
  }

  const formattedQuestions = questions.map((q, index) => ({
    question: q.question,
    options: q.options, // Extracted directly as JSONB objects
    correct_answer: q.correct_answer,
    explanation: q.explanation,
    position: q.position ? parseInt(q.position) : index + 1,
    quizId,
  }));

  await QuizQuestion.bulkCreate(formattedQuestions);

  const createdQuestions = await QuizQuestion.findAll({
    where: { quizId },
    order: [['position', 'ASC']],
  });

  res.status(201).json({
    message: 'Questions added successfully',
    data: createdQuestions,
  });
};

// Process Quiz Attempt
const attemptQuiz = async (req, res) => {
  const { quizId } = req.params;
  const { answers } = req.body; // Map structure: { "questionId": "answer_string" }
  const userId = req.user.id;

  const quiz = await Quiz.findByPk(quizId);
  if (!quiz) {
    throw new AppError('Quiz not found!', 404);
  }

  const questions = await QuizQuestion.findAll({ where: { quizId } });
  if (questions.length === 0) {
    throw new AppError('Quiz has no operational questions!', 400);
  }

  let correctCount = 0;
  questions.forEach((q) => {
    const studentAnswer = answers[q.id];
    if (studentAnswer && studentAnswer === q.correct_answer) {
      correctCount++;
    }
  });

  const scorePercentage = (correctCount / questions.length) * 100;
  const passed = scorePercentage >= 70; // Hardcoded 70% passing threshold constraint

  const attempt = await QuizAttempt.create({
    answers,
    passed,
    attempt_at: new Date(),
    userId,
    quizId,
  });

  // Automated Certificate Generation Workflow
  let certificate = null;
  if (passed) {
    const progress = await course_progress.findOne({
      where: { userId, courseId: quiz.courseId },
    });

    // Check if progress parameters reveal full course completion (100% lessons completed)
    if (progress && (progress.is_completed || parseFloat(progress.percentage) >= 100)) {
      const courseQuizzes = await Quiz.findAll({
        where: { courseId: quiz.courseId }
      });
      
      let passedAllQuizzes = true;
      if (courseQuizzes.length > 0) {
        const quizIds = courseQuizzes.map(q => q.id);
        const passedAttempts = await QuizAttempt.findAll({
          where: {
            userId,
            quizId: { [Op.in]: quizIds },
            passed: true
          }
        });
        const uniquePassedQuizIds = new Set(passedAttempts.map(a => a.quizId));
        if (uniquePassedQuizIds.size < courseQuizzes.length) {
          passedAllQuizzes = false;
        }
      }

      if (passedAllQuizzes) {
        const existingCert = await Certificate.findOne({
          where: { userId, courseId: quiz.courseId },
        });

        if (!existingCert) {
          certificate = await Certificate.create({
            verification_id: uuidv4(),
            issued_at: new Date(),
            userId,
            courseId: quiz.courseId,
          });
        } else {
          certificate = existingCert;
        }
      }
    }
  }

  res.status(201).json({
    message: 'Quiz attempt processed successfully',
    data: {
      attempt,
      scorePercentage,
      passed,
      certificateGenerated: !!certificate,
      certificate,
    },
  });
};

// Get My Quiz Attempts
const getMyAttempts = async (req, res, next) => {
  const { quizId } = req.params;
  const userId = req.user.id;

  const attempts = await QuizAttempt.findAll({
    where: { quizId, userId },
    order: [['attempt_at', 'DESC']],
  });

  res.status(200).json({
    message: 'Attempts retrieved successfully',
    data: attempts,
  });
};

/**
 * Get a quiz with its questions — for students to view before attempting.
 *
 * SECURITY: correct_answer and explanation are deliberately excluded from this response.
 * Students must not see answers before submitting. Grading happens server-side in attemptQuiz.
 *
 * Also returns the student's most recent attempt result so the frontend can show
 * "You scored 85% — Passed" or "You scored 60% — Try again" if they've already attempted.
 *
 * @route  GET /quizzes/:quizId
 * @access Private (authenticated users only)
 */
const getQuizById = async (req, res) => {
  // 1. Extract the quiz ID from the route params and the student's ID from the token
  const { quizId } = req.params;
  const userId = req.user.id;

  // 2. Find the quiz and include its questions, ordered by position
  const quiz = await Quiz.findOne({
    where: { id: quizId },
    include: [
      {
        model: QuizQuestion,
        as: 'questions',
        // IMPORTANT: never expose correct_answer or explanation to the student
        // before they submit — grading is done server-side in attemptQuiz
        attributes: ['id', 'question', 'options', 'position'],
        order: [['position', 'ASC']]
      }
    ]
  });

  // 3. If quiz not found, return 404
  if (!quiz) {
    throw new AppError('Quiz not found', 404);
  }

  // 4. Fetch the student's most recent attempt for this quiz (if any)
  //    The frontend uses this to show previous score and pass/fail status
  const lastAttempt = await QuizAttempt.findOne({
    where: { quizId, userId },
    order: [['attempt_at', 'DESC']],
    attributes: ['id', 'passed', 'attempt_at']
    // NOTE: we omit 'answers' here — no need to show submitted answers in the quiz view
  });

  // 5. Return the quiz with questions and last attempt result
  return res.status(200).json({
    status: 'success',
    message: 'Quiz retrieved successfully',
    data: {
      quiz,
      lastAttempt: lastAttempt || null  // null if student has never attempted this quiz
    }
  });
};

module.exports = {
  createQuiz,
  addQuestions,
  attemptQuiz,
  getMyAttempts,
  getQuizById,
};