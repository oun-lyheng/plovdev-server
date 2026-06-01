# PlovDev Frontend API Integration Guide

> **Base URL:** `http://localhost:3000/api/v1`  
> **Swagger Docs:** `http://localhost:3000/api-docs`  
> **Last updated:** June 2026  

This document is written for the **frontend team**. Every endpoint the UI needs is explained here with its exact URL, required headers, request body, and the response shape you will receive.

---

## Table of Contents

1. [Authentication Basics](#1-authentication-basics)
2. [Auth — Register / Login / Logout](#2-auth--register--login--logout)
3. [OTP Verification](#3-otp-verification)
4. [User Profile](#4-user-profile)
5. [Courses — Public](#5-courses--public)
6. [Courses — Teacher Actions](#6-courses--teacher-actions)
7. [Sections & Lessons](#7-sections--lessons)
8. [Enrollments](#8-enrollments)
9. [Payments (ABA PayWay)](#9-payments-aba-payway)
10. [Learning Progress](#10-learning-progress)
11. [Quizzes](#11-quizzes)
12. [Certificates](#12-certificates)
13. [Reviews](#13-reviews)
14. [Q&A](#14-qa)
15. [Favorites (Wishlist + Jobs)](#15-favorites-wishlist--jobs)
16. [Job Board](#16-job-board)
17. [Instructor Dashboard](#17-instructor-dashboard)
18. [Admin Panel](#18-admin-panel)
19. [Page-by-Page API Map](#19-page-by-page-api-map)
20. [Common Error Codes](#20-common-error-codes)

---

## 1. Authentication Basics

### Sending the Token

Every **protected** route requires an `Authorization` header with the access token:

```
Authorization: Bearer <accessToken>
```

### Token Lifecycle

| Token | Expires | Where stored |
|---|---|---|
| `accessToken` | 15 minutes | Memory / state (NOT localStorage) |
| `refreshToken` | 7 days | HttpOnly cookie (set by backend automatically) |

### Refresh Flow

When you get a `401` on any request, call the refresh endpoint to get a new access token:

```
POST /auth/refreshtoken
```
No body needed — the refresh token is read from the cookie automatically.

```json
// Response
{
  "accessToken": "eyJhbG..."
}
```

---

## 2. Auth — Register / Login / Logout

### Register

```
POST /auth/register
Content-Type: application/json
```

```json
// Body
{
  "fullName": "Dara Chea",
  "email": "dara@example.com",
  "password": "SecurePass123",
  "phoneNumber": "012345678",   // optional
  "gender": "male"              // "male" | "female" | "other"
}
```

```json
// Success response 201
{
  "status": "success",
  "message": "Registration successful. Please check your email for the OTP."
}
```

> After registration, the user must verify their email with the OTP before they can log in.

---

### Login

```
POST /auth/login
Content-Type: application/json
```

```json
// Body
{
  "email": "dara@example.com",
  "password": "SecurePass123"
}
```

```json
// Success response 200
{
  "status": "success",
  "message": "Login successful",
  "accessToken": "eyJhbG...",
  "user": {
    "id": 1,
    "fullName": "Dara Chea",
    "userName": "dara-chea",
    "email": "dara@example.com",
    "role": "user",
    "is_verified": true
  }
}
```

> The `refreshToken` is set as an HttpOnly cookie automatically. You only need to store `accessToken` in memory.

---

### Login with Google

```
GET /auth/google
```
Just redirect the browser to this URL. Google handles the rest.

After callback, the backend redirects to `FRONTEND_URL` with the token in the query string.
The frontend reads `?accessToken=...` from the URL and stores it.

---

### Logout

```
POST /auth/logout
Authorization: Bearer <accessToken>
```

```json
// Success response 200
{
  "status": "success",
  "message": "Logged out successfully"
}
```

---

### Get Current User (Me)

```
GET /users/me
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "id": 1,
  "fullName": "Dara Chea",
  "userName": "dara-chea",
  "email": "dara@example.com",
  "role": "user",
  "is_verified": true,
  "auth_provider": "local"
}
```

---

### Change Password

```
POST /auth/change-password
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{
  "currentPassword": "OldPass123",
  "newPassword": "NewPass456"
}
```

---

### Forgot Password Flow

```
1. POST /auth/forgot-password        → sends OTP to email
2. POST /auth/verify-forgot-otp      → validates OTP, returns a reset token
3. POST /auth/reset-password         → sets the new password
```

**Step 1:**
```json
// Body
{ "email": "dara@example.com" }
```

**Step 2:**
```json
// Body
{ "email": "dara@example.com", "otp": "123456" }
// Response includes a short-lived reset token
```

**Step 3:**
```json
// Body
{ "email": "dara@example.com", "newPassword": "NewPass789" }
```

---

## 3. OTP Verification

After registration, the user receives an OTP email. The frontend must call:

### Verify OTP

```
POST /auth/verify-otp
Content-Type: application/json
```

```json
// Body
{
  "email": "dara@example.com",
  "otp": "123456"
}
```

```json
// Success response — returns tokens (user is now logged in)
{
  "status": "success",
  "message": "Email verified successfully",
  "accessToken": "eyJhbG..."
}
```

---

### Resend OTP

```
POST /auth/resend-otp
Content-Type: application/json
```

```json
// Body
{ "email": "dara@example.com" }
```

---

## 4. User Profile

### Create Profile (first time)

```
POST /user/me/profile
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```

| Field | Type | Notes |
|---|---|---|
| `file` | File | Profile picture (converted to webp) |
| `bio` | string | About the user |
| `yearsExp` | number | Years of experience |
| `github_url` | string | GitHub link |
| `accountName` | string | ABA account name (for teachers) |
| `accountNumber` | string | ABA account number |

---

### Update Profile

```
PUT /user/me/profile
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```
Same fields as create. Only include the fields you want to update.

---

### Get My Profile

```
GET /user/me/profile
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "status": "success",
  "data": {
    "id": 1,
    "profileUrl": "https://res.cloudinary.com/...",
    "bio": "Backend developer...",
    "yearsExp": 3,
    "avgRating": 4.5,
    "total_students": 120,
    "github_url": "https://github.com/...",
    "userId": 1
  }
}
```

---

### Get Any User's Profile (Public)

```
GET /user/profile/:userId
```
No auth required. Returns public profile info.

---

## 5. Courses — Public

### Get All Courses (Course Listing Page)

```
GET /courses
```

**Query params:**

| Param | Type | Example | Notes |
|---|---|---|---|
| `page` | number | `1` | Default: 1 |
| `limit` | number | `12` | Default: 12 |
| `search` | string | `python` | Searches title + description |
| `categoryId` | number | `3` | Filter by category |
| `sort` | string | `popular` or `new` | Sorting order |

```json
// Response
{
  "total": 100,
  "page": 1,
  "totalPages": 9,
  "courses": [
    {
      "id": 5,
      "title_en": "Complete Python Bootcamp",
      "thumbnailUrl": "https://...",
      "price": 15.00,
      "original_price": 25.00,
      "avgRating": 4.8,
      "totalStudents": 500,
      "is_best_seller": true,
      "teacher": { "id": 2, "fullName": "Sothea Ly", "userName": "sothea.ly" },
      "category": [{ "id": 1, "name": "Python", "iconUrl": "..." }],
      "sections": [
        {
          "id": 1, "title": "Introduction",
          "lessons": [
            { "id": 1, "title": "Welcome", "duration_secs": 75, "is_free_preview": true }
          ]
        }
      ]
    }
  ]
}
```

---

### Get Landing Page Data

```
GET /courses/landing
```

Returns popular courses (top 4), new courses (top 4), and platform stats.

```json
{
  "data": {
    "popularCourses": [...],
    "newCourses": [...],
    "stats": {
      "students": 1500,
      "instructors": 45,
      "courses": 80,
      "activeJobs": 12
    }
  }
}
```

---

### Get Single Course (Course Detail Page)

```
GET /courses/:courseId
Authorization: Bearer <accessToken>   ← optional, but include it if logged in
```

```json
// Response
{
  "course": {
    "id": 5,
    "title_en": "Complete Python Bootcamp",
    "description": "...",
    "what_you_learn": "...",
    "thumbnailUrl": "...",
    "price": 15.00,
    "avgRating": 4.8,
    "totalStudents": 500,
    "total_duration_secs": 36000,
    "teacher": { "id": 2, "fullName": "Sothea Ly", "userName": "sothea.ly" },
    "category": [...],
    "sections": [
      {
        "title": "Introduction",
        "lessons": [
          {
            "id": 1,
            "title": "Welcome",
            "duration_secs": 75,
            "is_free_preview": true,
            "videoUrl": "https://..."    // ← only shown if is_free_preview OR user is enrolled
          }
        ]
      }
    ],
    "reviews": [...]
  },
  "isEnrolled": true   // ← use this to show "Continue Learning" vs "Enroll Now"
}
```

> **Important:** `videoUrl` is `null` for non-free-preview lessons if the user is not enrolled.

---

### Get Course Content (Learning Page — Enrolled Only)

```
GET /courses/:courseId/content
Authorization: Bearer <accessToken>
```

Returns sections + lesson titles. `videoUrl` is NOT included here — you load the video separately per lesson.

---

## 6. Courses — Teacher Actions

### Create a Course

```
POST /courses
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```

| Field | Type | Required |
|---|---|---|
| `thumbnail` | File | No |
| `title_en` | string | Yes |
| `description` | string | No |
| `what_you_learn` | string | No |
| `price` | number | No (default 0) |
| `original_price` | number | No |
| `category_id` | number | No |

---

### Update Course

```
PUT /courses/:courseId
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```
Same fields as create. Only send what you want to change.

---

### Submit Course for Review

```
POST /courses/:courseId/submit
Authorization: Bearer <accessToken>
```
Changes status from `draft` → `pending review`. Admin must approve before it goes live.

---

### Archive Course

```
POST /courses/:courseId/archive
Authorization: Bearer <accessToken>
```
Only works on `published` courses. Changes status to `archived`.

---

### Get My Courses (Teacher)

```
GET /courses/me
Authorization: Bearer <accessToken>
```
Returns all courses created by the logged-in user, regardless of status.

---

## 7. Sections & Lessons

### Get All Sections + Lessons for a Course (includes Section Quiz)

```
GET /course/:courseId/sections
Authorization: Bearer <accessToken>
```

```json
// Response — used to build the sidebar on the learning page
// Each section now includes a `quiz` field (null if no quiz for that section)
{
  "sections": [
    {
      "id": 1,
      "title": "Introduction",
      "position": 1,
      "lessons": [
        { "id": 1, "title": "Welcome", "duration_secs": 75, "is_free_preview": true, "position": 1 },
        { "id": 2, "title": "What is Python?", "duration_secs": 90, "is_free_preview": false, "position": 2 }
      ],
      "quiz": {
        "id": 3,
        "title": "Section 1 Quiz",
        "questions": [
          {
            "id": 1,
            "question": "What is Python?",
            "options": ["A snake", "A programming language", "Both", "Neither"],
            "position": 1
            // NOTE: correct_answer is intentionally excluded — grading is server-side
          }
        ]
      }
    },
    {
      "id": 2,
      "title": "Loops & Functions",
      "position": 2,
      "lessons": [...],
      "quiz": null   // ← this section has no quiz
    }
  ]
}
```

**How to use `quiz` in the sidebar:**
```javascript
// After rendering all lessons of a section, check if it has a quiz
if (section.quiz) {
  // Show a "📝 Take Quiz" item at the bottom of that section's lesson list
  // Store section.quiz.id to call GET /quizzes/:quizId when clicked
}
```

---

### Get Single Lesson (with Video URL)

```
GET /section/:sectionId/lesson/:lessonId
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "lesson": {
    "id": 2,
    "title": "What is Python?",
    "videoUrl": "https://res.cloudinary.com/...",   // ← actual video to play
    "duration_secs": 90,
    "is_free_preview": false,
    "position": 2,
    "section": {
      "id": 1,
      "title": "Introduction",
      "course": { "id": 5, "title_en": "Complete Python Bootcamp" }
    }
  }
}
```

> If the user is not enrolled and the lesson is not a free preview → `403 Access denied`.

---

### Teacher: Create Section

```
POST /course/:courseId/section
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{ "title": "Introduction", "position": 1 }
```

---

### Teacher: Create Lesson (with video upload)

```
POST /section/:sectionId/lesson
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```

| Field | Type | Notes |
|---|---|---|
| `video` | File | The lesson video file |
| `title` | string | Required |
| `is_free_preview` | boolean | `"true"` or `"false"` |
| `position` | number | Optional |

---

### Teacher: Update Lesson

```
PUT /lesson/:lessonId
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```
Same fields as create. You can update just the title without re-uploading the video.

---

### Teacher: Delete Lesson

```
DELETE /lesson/:lessonId
Authorization: Bearer <accessToken>
```

---

## 8. Enrollments

### Enroll in a Course

```
POST /enrollments
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{ "courseId": 5 }
```

- **Free course (price = 0):** Enrolls immediately.
- **Paid course:** Returns a `402` with a message to initiate payment first.

```json
// Success
{
  "status": "success",
  "message": "Enrolled successfully",
  "data": {
    "enrollmentId": 12,
    "courseId": 5,
    "enrollmentAt": "2026-06-01T..."
  }
}
```

---

### Get My Enrolled Courses (My Learning — In Process & Complete)

```
GET /enrollments/my-courses
Authorization: Bearer <accessToken>
```

```json
// Response — use this for the "My Learning" page tabs
{
  "data": [
    {
      "id": 12,
      "enrollmentAt": "2026-05-20T...",
      "course": {
        "id": 5,
        "title_en": "Complete Python Bootcamp",
        "thumbnailUrl": "https://...",
        "teacher": { "fullName": "Sothea Ly" },
        "course_progress": [
          {
            "percentage": 70.00,          // ← for the progress bar
            "is_completed": false,        // ← false = "In Process", true = "Complete"
            "lastLessonId": 8
          }
        ],
        "upNextLesson": {
          "id": 9,
          "title": "Lesson 2 - Loop",    // ← shown as "Up next: Lesson 2 - Loop"
          "position": 2
        }
      }
    }
  ]
}
```

**Frontend filtering:**
```javascript
const inProcess  = data.filter(e => !e.course.course_progress[0]?.is_completed)
const completed  = data.filter(e =>  e.course.course_progress[0]?.is_completed)
```

**Resume Video button:**
```javascript
// Navigate to the learning page with the next lesson pre-selected
navigate(`/courses/${courseId}/learn?lessonId=${upNextLesson.id}&sectionId=${upNextLesson.sectionId}`)
```

---

## 9. Payments (ABA PayWay)

### Step 1 — Initiate Payment (generate QR)

```
POST /payments/initiate
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{ "courseId": 5 }
```

```json
// Response — render the QR image for the user to scan
{
  "status": "success",
  "data": {
    "tranId": "PLV-1717200000-5",
    "qrImage": "data:image/png;base64,...",   // ← QR code image (base64)
    "amount": 15.00,
    "currency": "USD"
  }
}
```

---

### Step 2 — Poll Payment Status

After showing the QR, poll this every 3 seconds until `status` is `"SUCCESS"`:

```
GET /payments/check-status/:tranId
Authorization: Bearer <accessToken>
```

```json
// Response when paid
{
  "status": "success",
  "data": {
    "paymentStatus": "SUCCESS",
    "enrolled": true   // ← user is now enrolled, redirect to learning page
  }
}
```

> When `paymentStatus === "SUCCESS"`, stop polling and redirect to `GET /courses/:courseId/content`.

---

## 10. Learning Progress

### Mark a Lesson as Complete / Incomplete (Toggle)

Call this when the student finishes watching a lesson or unchecks the circle:

```
PATCH /courses/:courseId/lessons/:lessonId/progress/toggle
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "status": "success",
  "message": "Lesson marked as completed.",
  "data": {
    "lessonProgress": {
      "lessonId": 9,
      "is_complete": true,
      "completedAt": "2026-06-01T..."
    },
    "courseProgress": {
      "percentage": 75.00,
      "is_completed": false,
      "completed_lessons": 9,
      "total_lessons": 12,
      "lastLessonId": 9
    },
    "certificateGenerated": false,
    "certificate": null
  }
}
```

> If `certificateGenerated === true` → show a 🎉 congratulations modal and navigate to the Certificates tab.

---

### Get All Completed Lesson IDs (for sidebar checkmarks)

```
GET /courses/:courseId/progress/lessons
Authorization: Bearer <accessToken>
```

```json
// Response — array of completed lesson progress records
{
  "data": [
    { "lessonId": 1, "is_complete": true, "completedAt": "2026-05-30T..." },
    { "lessonId": 3, "is_complete": true, "completedAt": "2026-05-31T..." }
  ]
}
```

**Usage:** Build a `Set` from `lessonId`s to quickly check if a lesson circle should be filled:
```javascript
const completedIds = new Set(data.map(l => l.lessonId))
const isCompleted = completedIds.has(lesson.id)  // true → show filled circle
```

---

### Get My Course Progress

```
GET /courses/:courseId/progress/me
Authorization: Bearer <accessToken>
```

```json
{
  "data": {
    "percentage": 75.00,
    "completed_lessons": 9,
    "total_lessons": 12,
    "is_completed": false,
    "last_accessed": "2026-06-01T...",
    "lastLessonId": 9
  }
}
```

---

## 11. Quizzes

### Quiz Types

There are two types of quizzes on PlovDev:

| Type | `sectionId` | When shown | Effect |
|---|---|---|---|
| **Section quiz** | set to a section ID | After all lessons in a section | No certificate, just a score |
| **Final quiz** | `null` | After all sections (end of course) | Passing + 100% lessons = 🎉 certificate |

The `GET /course/:courseId/sections` response includes the section quiz in each section's `quiz` field. The final quiz (if any) must be fetched separately via `GET /quizzes/:quizId`.

---

### Step 1 — Fetch Quiz Questions (before showing the quiz form)

```
GET /quizzes/:quizId
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "status": "success",
  "data": {
    "quiz": {
      "id": 3,
      "title": "Section 1 Quiz",
      "courseId": 5,
      "sectionId": 1,     // null if this is the final course quiz
      "questions": [
        {
          "id": 1,
          "question": "What is Python?",
          "options": ["A snake", "A programming language", "Both", "Neither"],
          "position": 1
          // correct_answer is NOT returned here — students must not see it before submitting
        },
        {
          "id": 2,
          "question": "Which keyword defines a function in Python?",
          "options": ["func", "def", "function", "lambda"],
          "position": 2
        }
      ]
    },
    "lastAttempt": {
      "id": 2,
      "passed": false,
      "attempt_at": "2026-06-01T..."
    }   // null if student has never attempted this quiz
  }
}
```

**How to use `lastAttempt`:**
```javascript
if (lastAttempt === null) {
  // First time — show the quiz form
} else if (lastAttempt.passed) {
  // Show "✅ Passed" badge — no need to show the quiz again
} else {
  // Show score + "Try Again" button
}
```

---

### Step 2 — Submit Answers (Attempt a Quiz)

```
POST /quizzes/:quizId/attempt
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body — map of questionId (as string) → selected answer string
// The answer string must exactly match one of the values in the question's `options` array
{
  "answers": {
    "1": "A programming language",
    "2": "def"
  }
}
```

```json
// Response
{
  "data": {
    "attempt": { "id": 5, "passed": true, "attempt_at": "2026-06-01T..." },
    "scorePercentage": 85,
    "passed": true,
    "certificateGenerated": true,   // ← only true for FINAL quiz when all lessons done
    "certificate": {
      "verification_id": "uuid-here",
      "issued_at": "2026-06-01T..."
    }
  }
}
```

> **Passing score is 70%.** If `passed === false`, show the score and a "Try Again" button. Students can retry unlimited times.

> If `certificateGenerated === true` → show a 🎉 congratulations modal and redirect to the Certificate tab.

---

### Get My Quiz Attempts History

```
GET /quizzes/:quizId/attempts/me
Authorization: Bearer <accessToken>
```

Returns all previous attempts by the current user for this quiz, ordered newest first.

---

## 12. Certificates

### Get My Certificates (My Learning → Certificate Tab)

```
GET /certificates/me
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "data": [
    {
      "id": 1,
      "verification_id": "a1b2c3d4-...",
      "issued_at": "2026-06-01T...",
      "course": {
        "id": 5,
        "title_en": "Complete Python Bootcamp",
        "thumbnailUrl": "https://...",
        "total_duration_secs": 36000,
        "teacher": {
          "fullName": "Sothea Ly",
          "userName": "sothea.ly",
          "userProfile": { "profileUrl": "https://..." }
        }
      }
    }
  ]
}
```

**Certificate card should show:**
- Course thumbnail
- Course title
- Teacher name
- Issue date
- "Verify" button linking to: `plovdev.com/certificates/<verification_id>`

---

### Verify a Certificate (Public — no auth needed)

```
GET /certificates/:verificationId
```

```json
// Response
{
  "data": {
    "verification_id": "a1b2c3d4-...",
    "issued_at": "2026-06-01T...",
    "user": {
      "fullName": "Dara Chea",
      "userProfile": { "profileUrl": "https://..." }
    },
    "course": {
      "title_en": "Complete Python Bootcamp",
      "description": "...",
      "teacher": { "fullName": "Sothea Ly" }
    }
  }
}
```

---

## 13. Reviews

### Post a Review

```
POST /courses/:courseId/reviews
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{
  "rating": 5,           // 1–5
  "body": "Great course!"
}
```

---

### Get Course Reviews

Reviews are included in `GET /courses/:courseId` inside the `reviews` array. No separate call needed.

---

## 14. Q&A

### Get Q&A for a Lesson

```
GET /lessons/:lessonId/qa
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "data": [
    {
      "id": 1,
      "body": "What is the difference between list and tuple?",
      "is_answered": true,
      "createdAt": "2026-05-30T...",
      "user": {
        "fullName": "Dara Chea",
        "userProfile": { "profileUrl": "https://..." }
      },
      "replies": [
        {
          "id": 1,
          "body": "A list is mutable, a tuple is not.",
          "createdAt": "2026-05-30T...",
          "user": {
            "fullName": "Sothea Ly",
            "role": "user",
            "userProfile": { "profileUrl": "https://..." }
          }
        }
      ]
    }
  ]
}
```

---

### Post a Question

```
POST /lessons/:lessonId/qa
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{ "body": "Why does this code give an error?" }
```

---

### Reply to a Question

```
POST /qa/:postId/replies
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
// Body
{ "body": "That error is because..." }
```

---

## 15. Favorites (Wishlist + Jobs)

### Toggle Course as Favorite

```
PATCH /favorites/courses/:courseId
Authorization: Bearer <accessToken>
```

```json
// Response when added
{ "status": "success", "message": "Course added to favorites", "isFavorite": true }

// Response when removed
{ "status": "success", "message": "Course removed from favorites", "isFavorite": false }
```

---

### Get My Favorited Courses (My Learning → Favorite → Courses Tab)

```
GET /favorites/courses
Authorization: Bearer <accessToken>
```

Returns wishlist items with full course info + teacher + categories + `isEnrolled`.

---

### Toggle Job as Favorite

```
PATCH /favorites/jobs/:jobId
Authorization: Bearer <accessToken>
```

Only published jobs can be favorited. Returns `isFavorite: true/false`.

---

### Get My Favorited Jobs (My Learning → Favorite → Jobs Tab)

```
GET /favorites/jobs
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "data": [
    {
      "id": 3,
      "jobId": 7,
      "job": {
        "id": 7,
        "title": "DevOps Engineer",
        "company_name": "ABA Bank",
        "emp_type": "Full-time",
        "location": "Phnom Penh",
        "salary_min": 500,
        "salary_max": 800,
        "open_positions": 1,
        "skills": ["AWS", "Cloud", "DevOps"],
        "contact_email": "hr@aba.com.kh",
        "company_logo": "https://..."
      }
    }
  ]
}
```

---

## 16. Job Board

### Get All Published Jobs

```
GET /jobs
```

**Query params:**

| Param | Type | Example |
|---|---|---|
| `page` | number | `1` |
| `limit` | number | `10` |
| `search` | string | `DevOps` |
| `location` | string | `Phnom Penh` |
| `emp_type` | string | `Full-time` |

---

### Get Single Job Detail

```
GET /jobs/:id
```

Returns full job details. No auth required.

---

## 17. Instructor Dashboard

### Get Teacher Dashboard Stats

```
GET /user/teacher-dashboard
Authorization: Bearer <accessToken>
```

```json
// Response
{
  "data": {
    "totalCourses": 5,
    "totalStudents": 230,
    "totalRevenue": 1450.00,
    "avgRating": 4.6,
    "recentEnrollments": [...],
    "courseStats": [...]
  }
}
```

---

### Get My Students

```
GET /user/teacher-students
Authorization: Bearer <accessToken>
```

---

### Get My Q&A Questions (from all my courses)

```
GET /user/teacher-questions
Authorization: Bearer <accessToken>
```

---

### Get Single Question Thread

```
GET /user/teacher-questions/:postId
Authorization: Bearer <accessToken>
```

---

### Reply to a Question (as Teacher)

```
POST /user/teacher-questions/:postId/replies
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{ "body": "Great question! Here's the answer..." }
```

---

### Get My Payout History

```
GET /user/payouts
Authorization: Bearer <accessToken>
```

---

### Update Payout Details (ABA + KHQR)

```
PUT /user/payouts/details
Authorization: Bearer <accessToken>
Content-Type: multipart/form-data
```

| Field | Type | Notes |
|---|---|---|
| `khqr` | File | KHQR image |
| `accountName` | string | ABA account name |
| `accountNumber` | string | ABA account number |

---

## 18. Admin Panel

> All admin routes require `role: "admin"` in the JWT. Base path is `/api/v1/admin/...`

### Dashboard

```
GET /admin/dashboard
Authorization: Bearer <adminToken>
```

---

### User Management

```
GET    /admin/users                  → list all users
POST   /admin/users                  → create user manually
PATCH  /admin/users/:id/block        → block or unblock user (toggle)
DELETE /admin/users/:id              → delete user
```

---

### Course Approvals

```
GET    /admin/courses                → all courses (any status)
GET    /admin/courses/pending        → courses waiting for review
GET    /admin/courses/:id            → single course details
PATCH  /admin/courses/:id/approve   → publish the course
PATCH  /admin/courses/:id/reject    → reject with reason
PATCH  /admin/courses/:id/request-change → ask teacher to edit
```

**Reject body:**
```json
{ "rejected_reason": "Missing prerequisites section." }
```

---

### Job Board

```
GET    /admin/jobs                   → all jobs
GET    /admin/jobs/:id               → single job
PATCH  /admin/jobs/:id/approve      → publish the job
PATCH  /admin/jobs/:id/reject       → reject the job
DELETE /admin/jobs/:id              → delete the job
```

---

### Payments & Payouts

```
GET    /admin/payments               → all student payments
GET    /admin/payouts                → all teacher payouts
GET    /admin/payouts/pending        → pending payout requests
PATCH  /admin/payouts/:id/approve   → approve payout + upload receipt (multipart/form-data, field: "receipt")
PATCH  /admin/payouts/:id/reject    → reject payout
```

---

## 19. Page-by-Page API Map

Here is the **exact sequence of API calls** each page needs, so you know what to fetch when.

### 🏠 Home / Landing Page
```
GET /courses/landing
```

### 📚 Course Listing Page
```
GET /courses?page=1&limit=12&search=...&categoryId=...&sort=popular
```

### 📖 Course Detail Page
```
GET /courses/:courseId          ← main data (includes sections, reviews, isEnrolled)
```

### 🎓 Learning Page (after clicking Resume Video)

**Initial page load (3 parallel calls):**
```
GET /course/:courseId/sections              ← sidebar: sections + lessons + section quizzes
GET /courses/:courseId/progress/lessons     ← which lesson circles to check off (filled vs empty)
GET /section/:sectionId/lesson/:lessonId   ← the video to play (use upNextLesson.id)
```

**Also load Q&A for the current lesson:**
```
GET /lessons/:lessonId/qa
```

**When the video finishes (`onEnded` event):**
```
PATCH /courses/:courseId/lessons/:lessonId/progress/toggle
→ response includes updated percentage + certificateGenerated flag
→ if certificateGenerated === true → show 🎉 modal
```

**When student clicks a section quiz in the sidebar:**
```
GET /quizzes/:quizId            ← load questions + check if already passed
POST /quizzes/:quizId/attempt  ← submit answers → get score + passed flag
```

**When student submits a Q&A question:**
```
POST /lessons/:lessonId/qa
```

**When student switches to a different lesson:**
```
GET /section/:sectionId/lesson/:lessonId   ← new lesson video URL
GET /lessons/:lessonId/qa                  ← new lesson Q&A
```

### 📊 My Learning Page
```
GET /enrollments/my-courses     ← In Process + Complete tabs (split by is_completed)
GET /favorites/courses          ← Favorite → Courses tab
GET /favorites/jobs             ← Favorite → Jobs tab
GET /certificates/me            ← Certificate tab
```

### 🏆 Certificate Verify Page (public)
```
GET /certificates/:verificationId
```

### 💼 Job Board Page
```
GET /jobs?page=1&search=...&location=...&emp_type=...
```

### 👨‍🏫 Instructor Dashboard
```
GET /user/teacher-dashboard
GET /courses/me
GET /user/teacher-students
GET /user/teacher-questions
GET /user/payouts
```

### 🔐 Admin Panel
```
GET /admin/dashboard
GET /admin/courses/pending
GET /admin/jobs
GET /admin/payouts/pending
GET /admin/users
```

---

## 20. Common Error Codes

| Status | Meaning | When it happens |
|---|---|---|
| `400` | Bad Request | Missing required fields, wrong data format |
| `401` | Unauthorized | Token missing or expired → call `POST /auth/refreshtoken` |
| `402` | Payment Required | Trying to enroll in a paid course without payment |
| `403` | Forbidden | Not enrolled, trying to access non-free lesson OR account blocked |
| `404` | Not Found | Resource doesn't exist |
| `409` | Conflict | Already enrolled, duplicate review, etc. |
| `500` | Server Error | Bug on our side — report to backend team |

### Standard Error Response Shape

```json
{
  "status": "fail",
  "message": "You are not enrolled in this course."
}
```

### Standard Success Response Shape

```json
{
  "status": "success",
  "message": "Human readable message",
  "data": { ... }
}
```

---

## Tips for the Frontend Team

1. **Always send the token.** Even on public pages like `GET /courses/:courseId`, if the user is logged in, send the token — the backend uses it to set `isEnrolled` and show video URLs.

2. **Handle 401 globally.** Set up an Axios interceptor that automatically calls `POST /auth/refreshtoken` on any 401 and retries the original request.

3. **`is_completed` vs `percentage`.** Use `is_completed` for tab filtering (Complete vs In Process). Use `percentage` for the progress bar.

4. **`upNextLesson`** is already calculated by the backend. Don't try to compute it yourself — just use what comes back.

5. **Favorites toggle returns `isFavorite`.** Use that boolean to immediately update the bookmark icon without refetching.

6. **Multipart forms.** Any endpoint that accepts files uses `multipart/form-data`. Don't send JSON for those — the file won't come through.

7. **Pagination is consistent.** Every list endpoint returns `{ pagination: { total, page, totalPages, limit } }`.
