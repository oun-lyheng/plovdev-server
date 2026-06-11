const dotenv = require("dotenv");
dotenv.config();

const { courses, sections, lessons } = require("./src/models");

async function checkDetails() {
  try {
    const course = await courses.findOne({
      where: { id: 28 },
      include: [
        {
          model: sections,
          as: 'sections',
          include: [
            {
              model: lessons,
              as: 'lessons'
            }
          ]
        }
      ]
    });

    if (!course) {
      console.log("Course 28 not found!");
      process.exit(1);
    }

    console.log(`Course Title: ${course.title_en}`);
    console.log(`Course total_duration_secs: ${course.total_duration_secs}`);
    
    course.sections.forEach(sec => {
      console.log(`\nSection: "${sec.title}" (ID: ${sec.id})`);
      sec.lessons.forEach(less => {
        console.log(`  Lesson: "${less.title}" (ID: ${less.id})`);
        console.log(`    videoUrl: ${less.videoUrl}`);
        console.log(`    videoPublicId: ${less.videoPublicId}`);
        console.log(`    duration_secs: ${less.duration_secs}`);
      });
    });

    process.exit(0);
  } catch (error) {
    console.error("Error checking details:", error);
    process.exit(1);
  }
}

checkDetails();
