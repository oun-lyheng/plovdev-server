const { Users, courses, Review } = require("../models");

const reviewComments = [
  "This course was amazing! The instructor explains complex topics in a very simple way.",
  "Excellent content, very well structured and easy to follow. Highly recommend!",
  "Good explanations, though I wish some sections went into more depth. Overall great value.",
  "Very practical and hands-on. I learned a lot of new skills that I can apply directly to my projects.",
  "One of the best courses on this topic. Clear audio, good slides, and great code examples.",
  "Pretty good course. Some parts were a bit slow, but the exercises were very useful."
];

async function seed() {
  try {
    const allUsers = await Users.findAll();
    const allCourses = await courses.findAll();

    if (allUsers.length === 0 || allCourses.length === 0) {
      console.log("Cannot seed reviews: Make sure you have both users and courses in the database first.");
      return;
    }

    console.log(`Found ${allUsers.length} users and ${allCourses.length} courses.`);

    // Clear existing reviews
    await Review.destroy({ where: {} });
    console.log("Cleared existing reviews.");

    let reviewsCreated = 0;

    for (const course of allCourses) {
      // Pick 2 to 4 random users to leave a review
      const numReviews = Math.floor(Math.random() * 3) + 2; // 2, 3 or 4 reviews
      const shuffledUsers = [...allUsers].sort(() => 0.5 - Math.random());
      const selectedUsers = shuffledUsers.slice(0, numReviews);

      let totalRating = 0;

      for (const user of selectedUsers) {
        const rating = Math.floor(Math.random() * 2) + 4; // rating 4 or 5
        const body = reviewComments[Math.floor(Math.random() * reviewComments.length)];

        await Review.create({
          rating,
          body,
          userId: user.id,
          courseId: course.id
        });
        totalRating += rating;
        reviewsCreated++;
      }

      // Update course stats
      const avgRating = parseFloat((totalRating / numReviews).toFixed(2));
      await course.update({
        avgRating,
        totalReview: numReviews
      });
      console.log(`Seeded ${numReviews} reviews for course: "${course.title_en}" (Avg Rating: ${avgRating})`);
    }

    console.log(`Successfully seeded ${reviewsCreated} reviews in the database!`);
  } catch (error) {
    console.error("Seeding failed:", error.message);
  } finally {
    process.exit();
  }
}

seed();
