# Dashboard Metrics Guide

Here is an overview of how the top metrics cards on the admin dashboard are calculated and rendered.

### 1. Top Course
* **What it counts:** Total enrolled students on each course.
* **How it becomes top:**
  - The database queries the courses table and counts how many students are currently enrolled in each course (`totalStudents`).
  - It sorts the courses in descending order (`ORDER BY totalStudents DESC`) and limits the list to the top 6.

### 2. Top Instructor
* **What it counts:** The sum of all students enrolled across all courses taught by that instructor.
* **How it becomes top:**
  - The query calculates a sum subquery: `SELECT SUM(totalStudents) FROM courses WHERE courses.teacherId = instructorId`.
  - It then ranks the instructors by this combined total (`totalInstructorStudents`) in descending order.
  - **Eligibility check:** A user is counted as an instructor here if they have a verified user profile or own at least one course.

### 3. Top Student
* **What it counts:** The total number of courses the student has enrolled in.
* **How it becomes top:**
  - The query counts the records in the enrollments table for each student: `SELECT COUNT(*) FROM enrollments WHERE enrollments.userId = studentId`.
  - It also queries their earned certificate count from the certificates table.
  - The students are sorted by their enrolled course count (`enrolledCoursesCount`) in descending order.
  - **Exclusion check:** To keep the list clean for active student metrics, anyone marked as verified, owning a course, or who has inputted instructor payout details is excluded from being counted as a student.
