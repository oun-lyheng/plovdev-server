# PlovDev Backend — Platform Master Overview

PlovDev is a Cambodian online learning and job board platform. The backend is built with **Node.js, Express, PostgreSQL, and Sequelize ORM**, featuring automated grading, payment integration (ABA PayWay), certificate generation, and an instructor portal.

---

## 1. System Architecture & Core Modules

The platform's features are organized into five primary architectural modules:

```text
               ┌────────────────────────────────────────────────────────┐
               │                  PlovDev Backend API                   │
               └───────────────────────────┬────────────────────────────┘
                                           │
         ┌───────────────────┬─────────────┴──────┬───────────────────┐
         ▼                   ▼                    ▼                   ▼
   ┌───────────┐       ┌───────────┐        ┌───────────┐       ┌───────────┐
   │   Auth    │       │ Payments  │        │ Learning  │       │ Analytics │
   │ & Session │       │  & Sales  │        │ & Quizzes │       │ & Payouts │
   └─────┬─────┘       └─────┬─────┘        └─────┬─────┘       └─────┬─────┘
         │                   │                    │                   │
         ▼                   ▼                    ▼                   ▼
   - Email OTP         - ABA PayWay         - Video Tracking    - Revenue Stats
   - JWT Auth          - Hash Signatures    - Auto-Certs        - Payout Ledger
   - Google OAuth      - Webhooks Callback  - Safe Quizzes      - Q&A Forums
```

### 1.1 Authentication & Session Management
*   **Sign-Up / Registration:** Local credentials are validated and passwords are hashed using `bcrypt` (10 rounds). A 6-digit OTP code is sent via email.
*   **Verification Gate:** Students verify their email via OTP, transitioning their database status to `is_verified = true` to allow login.
*   **Session Token Rotation (RTR):** Employs short-lived JWT Access Tokens (passed in the `Authorization` header) and long-lived Refresh Tokens stored in the database and issued via secure, `httpOnly`, CSRF-guarded cookies. On token rotation, the old refresh token is destroyed, issuing a fresh pair.
*   **Google OAuth:** Utilizes Passport.js Google Strategy to authenticate users, creating local accounts and redirecting back to the frontend with access tokens.
*   **Security Policies:** Rate limiting on login attempts (`loginLimiter` middleware) and database exclusions to prevent password hashes from leaving the server.

### 1.2 Course Curriculum & Progress Tracking
*   **Syllabus Hierarchy:** Courses contain multiple Sections, which hold Lessons (video lessons with durations).
*   **Completion Recalculation:** Students trigger progress toggles which calculate overall course completion percentages with `DECIMAL(6,2)` precision.
*   **Up Next Navigation:** The backend computes the student's next logical lesson based on their last accessed lesson and remaining incomplete items, preventing manual calculation by the client.

### 1.3 Quiz & Assessment Engine
*   **Interactive Testing:** Sections can contain inline quizzes, and courses contain a final course exam.
*   **Security Guard:** Question queries for outline views explicitly exclude `correct_answer` and `explanation` attributes to prevent browser-inspector cheating.
*   **Server-Side Grading:** Students submit responses. The backend grades the attempt, logs scores, and registers pass/fail statuses (70% threshold).
*   **Final Quiz:** Passing the final course quiz (where `sectionId = null`) is the primary academic requirement to trigger graduation.

### 1.4 Automatic Certification Workflow
*   **Double-Condition Verification:** A certificate is automatically issued if and only if **Course Progress is 100%** AND **the Final Quiz is passed**.
*   **Failsafe Generation:** The checks run asynchronously on both events (lesson completion and exam passing) to ensure instant generation whichever occurs last.
*   **Verification:** Generates a unique UUID verification ID, linking certificates to course and instructor metadata for public confirmation.

### 1.5 Payment Processing (ABA PayWay)
*   **Transaction Handshakes:** Secure purchase payloads are hashed using HMAC-SHA512 keys and encoded in Base64 before posting to ABA PayWay.
*   **Secure Webhook Receiver:** Direct server-to-server callback (`POST /payments/webhook`) processes payments securely in the background. It employs database transactions to verify transaction status, updates the ledger, auto-enrolls the student, generates admin notifications, and emails receipts.

### 1.6 Teacher Portal & Admin Dashboard
*   **Teacher Analytics:** Aggregates statistics (Lifetime Revenue, Active Students, Ratings) and dynamically generates month-grouped bar/pie charts.
*   **Payout Ledger:** Instructors upload KHQR images (stored on Cloudinary) to request withdrawals. Admins approve payouts and attach receipt file logs.
*   **Q&A Discussion Boards:** Students post questions on specific lessons. Teachers reply, triggering real-time email alerts to students.

---

## 2. Directory Layout & Module Index

```text
plovdev-backend/
├── docs/                      # Core System Documentation Guides
│   ├── AUTH_GUIDE.md          # Auth, cookies, rate limits, and block guidelines
│   ├── STUDENTS.md            # Student endpoints, certs, up-next, and wishlists
│   ├── TEACHERS.md            # Teacher dashboard details, payouts, and QA forums
│   └── FRONTEND_API_GUIDE.md  # Master JSON request/response schema docs
├── src/
│   ├── config/                # Database and third-party API configurations
│   ├── controller/            # Application Business Logic
│   │   ├── Auth.controller.js
│   │   ├── CourseProgress.controller.js
│   │   ├── payments.controller.js
│   │   └── ...
│   ├── middlewares/           # Routing Guards (Authenticate, Admin checks)
│   ├── models/                # Sequelize schemas (PostgreSQL definitions)
│   ├── routes/                # Express API Route Declarations
│   └── utils/                 # Email templates, Multer uploads, OTP generators
├── server.js                  # Application entrypoint
└── swagger.js                 # Swagger API documentation generator
```

---

## 3. Database Schema Index (Sequelize Models)

The following tables handle the application state (defined in [src/models/](./src/models/)):

| Model File | Table Name | Key Purpose & Details |
| :--- | :--- | :--- |
| [user.js](./src/models/user.js) | `Users` | Credentials, Google OAuth IDs, status flags, and roles (`admin`, `user`). |
| [user_profiles.js](./src/models/user_profiles.js) | `user_profiles` | User bio, avatar URL, payout bank details, and KHQR image links. |
| [otp_codes.js](./src/models/otp_codes.js) | `OtpCodes` | Temporary 6-digit verification codes and expiration timestamps. |
| [refreshtokens.js](./src/models/refreshtokens.js) | `refreshTokens` | Keeps active user sessions for JWT rotation. |
| [courses.js](./src/models/courses.js) | `courses` | Course titles, metadata, prices, average ratings, and publishing status. |
| [sections.js](./src/models/sections.js) | `sections` | Course sections (folders of lessons). |
| [lessons.js](./src/models/lessons.js) | `lessons` | Lesson titles, video URLs, and preview tags. |
| [lessonprogress.js](./src/models/lessonprogress.js) | `LessonProgress` | Tracks completion status of a student per video lesson. |
| [course_progress.js](./src/models/course_progress.js) | `course_progress` | Overall completion percentage (`DECIMAL(6,2)`) per course. |
| [enrollments.js](./src/models/enrollments.js) | `enrollments` | Connects users to purchased courses. |
| [payment.js](./src/models/payment.js) | `payments` | Records payment transaction amounts, statuses, and payment gateways. |
| [teacherpayout.js](./src/models/teacherpayout.js) | `TeacherPayouts` | Ledger of monthly payouts requested by teachers. |
| [quiz.js](./src/models/quiz.js) | `quizzes` | Stores quiz structures (linked to courses/sections). |
| [quizquestion.js](./src/models/quizquestion.js) | `quizquestions` | Multiple-choice questions (options, answers). |
| [quizattempt.js](./src/models/quizattempt.js) | `quizattempts` | Student submissions (answers, scores, pass/fail status). |
| [certificate.js](./src/models/certificate.js) | `Certificates` | Student credentials containing verification IDs. |
| [qapost.js](./src/models/qapost.js) | `qaposts` | Student Q&A discussion posts. |
| [qareply.js](./src/models/qareply.js) | `qareplies` | Teacher/user replies to Q&A discussion posts. |
| [favoritejob.js](./src/models/favoritejob.js) | `FavoriteJobs` | Job listings bookmarked by students. |
| [wishlist.js](./src/models/wishlist.js) | `wishlists` | Course favorites bookmarked by students. |

---

## 4. Key Architectural Flowcharts

### 4.1 Payment & Enrollment Flow (ABA Payway Webhook)
```text
  [ABA PayWay Gateway]                   [payments.webhook]                [PostgreSQL Database]
           │                                      │                                 │
           │── 1. POST /payments/webhook ────────>│                                 │
           │      (payload containing tran_id)    │── 2. Begin SQL Transaction ────>│
           │                                      │── 3. Find transaction ID ──────>│
           │                                      │<── [Pending Payment Record] ────│
           │                                      │                                 │
           │                                      │── 4. Verify status via PayWay ─> [ABA API Server]
           │                                      │<── [Status = APPROVED] ─────────│
           │                                      │                                 │
           │                                      │── 5. Update payment status ────>│
           │                                      │── 6. Create enrollment record ─>│
           │                                      │── 7. Instantiate progress ─────>│
           │                                      │── 8. Create admin notification ─>│
           │                                      │── 9. Commit SQL Transaction ───>│
           │                                      │                                 │
           │                                      │── 10. Send receipt email ──────> [SMTP Service]
           │<─ 11. Send OK (200) ─────────────────│                                 │
```

### 4.2 Two-Path Certificate Trigger Flow
```text
  [Student Action]                                 [Business Logic Checks]                  [Action]
         │                                                    │                                 │
         ├─── (A) Completes final lesson ────────────────────>│                                 │
         │                                                    │── [Is Course Progress 100%?]    │
         │                                                    │── [Passed Final Quiz?] ────────>│── [Issue Certificate]
         │                                                    │                                 │
         └─── (B) Passes final quiz ─────────────────────────>│                                 │
                                                              │── [Passed Final Quiz?]          │
                                                              │── [Is Course Progress 100%?] ──>│── [Issue Certificate]
```

---

## 5. Environment Setup & Execution

### 5.1 Local Installation
1.  Clone the repository and install npm packages:
    ```bash
    npm install
    ```
2.  Configure your local variables by creating a `.env` file (refer to `.env.example`).
3.  Synchronize the database schemas using migrations:
    ```bash
    npx sequelize-cli db:migrate
    ```
4.  Generate API docs and run the developer server:
    ```bash
    npm run dev
    ```

### 5.2 Development Commands
*   `npm start` – Runs production server (`node server.js`).
*   `npm run dev` – Runs hot-reloading development server (`nodemon server.js`).
*   `node swagger.js` – Refreshes Swagger UI schemas based on route annotations.
