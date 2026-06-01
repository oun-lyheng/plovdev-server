# Teacher & Instructor Features Documentation

This document describes the backend implementation for all teacher/instructor features, endpoints, data flow, and architectural models within the PlovDev platform.

---

## 1. Directory Structure and Files

| File Type | Project File Path | Primary Role & Description |
| :--- | :--- | :--- |
| **Controller** | `src/controller/Instructor.controller.js` | Handles metrics calculations, password security checks, Cloudinary KHQR uploads, and charts data generation. |
| **Routes** | `src/routes/Instructor.route.js` | Defines the API endpoints (URLs) and attaches authorization and file-upload middlewares. |
| **Courses Model** | `src/models/courses.js` | Tracks teacher's course metadata, review status, and average ratings. |
| **Enrollments Model** | `src/models/enrollments.js` | Stores records linking student profiles to purchased courses. |
| **Profiles Model** | `src/models/user_profiles.js` | Contains teacher biographies, profile URLs, and payout bank credentials. |
| **Payout Ledger** | `src/models/teacherpayout.js` | Ledger of teacher monthly payouts, statuses, and receipt files. |
| **Q&A Forums** | `src/models/qapost.js` & `src/models/qareply.js` | Stores discussion threads and responses between students and teachers. |

---

## 2. API Endpoint Breakdown

### A. Dashboard Metrics & Analytics
* **Route**: `GET /api/v1/user/teacher-dashboard`
* **Purpose**: Compiles all analytics cards, graphical chart payloads, and list items for the homepage layout of the teacher dashboard.
* **Data Flow**:
  1. **Stats Cards**:
     * `totalStudents`: Calculates the count of unique user IDs enrolled in any course created by this teacher.
     * `totalCourses`: The number of courses owned by this teacher.
     * `pendingCourses`: The number of courses waiting in `pending review` status.
     * `totalRevenue`: The sum of all payout amounts (`teacherPayout`) from approved payments.
     * `avgRating`: The average of ratings across all courses owned by the teacher.
  2. **Double-Bar Chart (Revenue vs. Enrollments)**:
     * Groups calculations by the last 6 months.
     * Pulls monthly sums of approved payouts and counts monthly student sign-ups.
  3. **Course Revenue Pie Chart**:
     * Calculates the share percentage of each course's revenue compared to the teacher's total lifetime earnings.
  4. **Curriculum "Up Next" Lesson Resolution**:
     * Resolves which lesson the teacher (when acting as a student) should watch next. It matches the section/lesson curriculum order against user progress records (`LessonProgress`) to find the first uncompleted lesson.

---

### B. Student Management
* **Route**: `GET /api/v1/user/teacher-students`
* **Purpose**: Lists students who have enrolled in courses created by the teacher.
* **Returned Details**:
  * Student Name, Email Address, and Avatar URL.
  * Enrolled course title and the date they joined.
  * Course progress score (e.g. `"25/100"` representing percentage completed).
  * Enrolled Status: Resolves to `"Active"` if the student has finished at least 5% of the course, otherwise `"Inactive"`.

---

### C. Q&A Community Forums
* **Route**: `GET /api/v1/user/teacher-questions` (Supports optional query `?status=unanswered`)
* **Purpose**: Lists discussion questions posted by students inside the teacher's courses. Shows context about the question body, student info, course title, lesson title, and replies count.
* **Route**: `GET /api/v1/user/teacher-questions/:postId`
* **Purpose**: Resolves the full discussion thread containing the original question plus all chronological replies.
* **Route**: `POST /api/v1/user/teacher-questions/:postId/replies`
* **Purpose**: Saves a new teacher reply to the forum, automatically updating the parent question state to `is_answered = true`.

---

### D. Financial Payout Ledger
* **Route**: `GET /api/v1/user/payouts`
* **Purpose**: Displays the teacher's financial stats.
  * Returns `lifetimeEarnings` and `nextExpectedPayout` totals.
  * Compiles `payoutHistory` list containing payout dates, ABA bank methods, billing periods, net amounts, payment status, and download receipt URLs.
  * Compiles `courses` list containing individual course performance details.
* **Route**: `PUT /api/v1/user/payouts/details`
* **Purpose**: Updates payout credentials (Bank name, Account name, and Account number) and accepts a single KHQR image scan, which is stored in Cloudinary under the `plovdev/khqrs` directory.

---

### E. Instructor Settings & Profile
* **Route**: `GET /api/v1/user/teacher-profile`
* **Purpose**: Pulls biography card details (fullName, avatar, bio, sign-up date) and bottom statistic totals (Total Students, Total Courses, Total Issued Certificates, Average Rating).
* **Route**: `PUT /api/v1/user/teacher-profile`
* **Purpose**: Updates settings components.
  * **FullName**: Updates user display name.
  * **Bio**: Updates teacher profile biography text.
  * **Avatar File Upload**: Handles file attachments using Multer and uploads them directly to Cloudinary.
  * **Change Password Security**: Checks current password matching using `bcrypt.compare`. Verifies new password credentials and updates the password hash in the `Users` table (Google OAuth log-ins are blocked from password settings updates).
