# Student Features Documentation

This document describes the backend implementation for all student/learner features, endpoints, data flow, and architectural models within the PlovDev platform.

---

## 1. Directory Structure and Files

| File Type | Project File Path | Primary Role & Description |
| :--- | :--- | :--- |
| **Controller** | `src/controller/CourseProgress.controller.js` | Manages tracking individual lesson completions, calculating course completion percentages, and triggering certificates. |
| **Controller** | `src/controller/Quiz.controller.js` | Grades student quiz attempts server-side, hides correct answers, and initiates certificate generation upon final exam success. |
| **Controller** | `src/controller/Certificate.controller.js` | Retrieves certificates earned by students and manages public-facing certificate verification page. |
| **Controller** | `src/controller/Favorite.controller.js` | Manages students' personal wishlists (favorite courses) and bookmarked job boards (favorite jobs). |
| **Routes** | `src/routes/CourseProgress.routes.js` | Defines endpoints for toggling lesson progress and fetching user-specific completion rates. |
| **Routes** | `src/routes/Quiz.routes.js` | Exposes endpoints for getting quiz info, submitting quiz answers, and reviewing historical attempts. |
| **Routes** | `src/routes/Certificate.route.js` | Private route for fetching student credentials and public route for credential verification. |
| **Routes** | `src/routes/Favorite.routes.js` | Defines toggle actions and retrieve routers for favorite courses and jobs. |

---

## 2. Core Workflows & Logic

### A. Automatic Certificate Generation (Two-Path Verification)
A certificate is awarded to a student if and only if **both** of the following conditions are met:
1.  The student's course progress percentage reaches **100%**.
2.  The student has successfully passed the **Final Course Quiz** (where `sectionId = null`) with a score of **70%** or higher.

To ensure instant generation whichever event occurs last, the verification code runs in two places:
1.  **Path A – Completing the final lesson:** Inside [CourseProgress.controller.js](../src/controller/CourseProgress.controller.js#L104-L129), once progress is recalculated to 100%, the backend checks if a passing attempt on the final quiz already exists. If yes, it generates the certificate.
2.  **Path B – Passing the final exam:** Inside [Quiz.controller.js](../src/controller/Quiz.controller.js#L117-L142), when the student passes the final quiz, the backend checks if their course progress is already 100%. If yes, it generates the certificate.

### B. "Up Next" Lesson Calculation
To prevent the frontend from calculating which lesson the student should study next, the backend computes this value dynamically using a positional scan.
*   **Location:** [Enrollment.controller.js](../src/controller/Enrollment.controller.js#L9-L54) (`getUpNextLesson` function)
*   **Logic:**
    1.  Collects all sections and lessons in curriculum order (sorted by `section.position ASC, lesson.position ASC`).
    2.  If the student has no progress records yet, it returns the very first lesson.
    3.  If they have progress, it finds the last accessed lesson ID and fetches the next lesson in sequence.
    4.  If they completed the last accessed lesson, it scans for and returns the first uncompleted lesson in the course.

### C. Sidebar Quiz Inclusion
To display section-level quizzes inside the course outline, quizzes are bundled directly in the section retrieval query.
*   **Location:** [Section.controller.js](../src/controller/Section.controller.js#L120-L172) (`getSections` function)
*   **Security Guard:** When fetching the quiz questions, the database query explicitly excludes `correct_answer` and `explanation` attributes to prevent students from reading the correct answers inside browser network inspectors before attempting.

---

## 3. API Endpoint Breakdown

### 3.1 Course Curriculum & Progress Tracking

*   **Toggle Lesson Completion**
    *   **Route:** `PATCH /courses/:courseId/lessons/:lessonId/progress/toggle`
    *   **Purpose:** Marks a lesson video as complete or incomplete. Recalculates course completion percentages using `DECIMAL(6,2)` precision to correctly store exact progress values.
*   **Get My Course Progress**
    *   **Route:** `GET /courses/:courseId/progress/me`
    *   **Purpose:** Returns the current student's status flag, percentage, and last accessed lesson ID for a specific course.
*   **Get My Enrolled Courses**
    *   **Route:** `GET /my-courses` (in `Enrollment.routes.js`)
    *   **Purpose:** Returns a list of all courses the student has purchased, including their progress percentages and pre-computed `upNextLesson` metadata.

### 3.2 Quiz & Assessments

*   **Get Quiz Details**
    *   **Route:** `GET /quizzes/:quizId`
    *   **Purpose:** Fetches quiz metadata and questions (excluding answers). Also returns the user's `lastAttempt` results (pass/fail, score) to render in the UI.
*   **Attempt Quiz**
    *   **Route:** `POST /quizzes/:quizId/attempt`
    *   **Purpose:** Accepts user answers, grades them server-side, records the attempt, and triggers certificate checks if it was the final exam.
*   **Get My Attempts**
    *   **Route:** `GET /quizzes/:quizId/attempts/me`
    *   **Purpose:** Returns the chronological attempt history for a specific quiz.

### 3.3 Certificates & Achievements

*   **Get My Certificates**
    *   **Route:** `GET /certificates/me`
    *   **Purpose:** Lists all certificates earned by the student, including associated courses and instructor details.
*   **Verify Certificate**
    *   **Route:** `GET /certificates/:verificationId`
    *   **Purpose:** Public page mapping verification UUIDs to confirm achievement legitimacy.

### 3.4 Favorites & Wishlist

*   **Toggle Course Wishlist**
    *   **Route:** `PATCH /favorites/courses/:courseId`
    *   **Purpose:** Adds or removes a course from the student's personal wishlist.
*   **Get Wishlisted Courses**
    *   **Route:** `GET /favorites/courses`
*   **Toggle Favorite Job**
    *   **Route:** `PATCH /favorites/jobs/:jobId`
    *   **Purpose:** Bookmark/unbookmark job postings. Only permits favoriting jobs that are actively `published`.
*   **Get Favorite Jobs**
    *   **Route:** `GET /favorites/jobs`
    *   **Purpose:** Returns favorited jobs. Automatically filters out any stale favorites if the job listing status was later updated (e.g. unpublished).
