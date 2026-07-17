const cron = require('node-cron');
const { Op } = require('sequelize');
const { JobListing, admin_notifications, Users } = require('../models');

const runExpiredJobsJob = async () => {
    console.log('Running expired jobs check...');
    try {
        const expiredJobs = await JobListing.findAll({
            where: {
                status: 'published',
                expires_at: {
                    [Op.lt]: new Date()
                },
                expired_notified: {
                    [Op.not]: true // false or null
                }
            }
        });

        for (const job of expiredJobs) {
            if (job.userId) {
                try {
                    const notification = await admin_notifications.create({
                        title: "Job Listing Expired",
                        message: `Your job listing "${job.title}" has expired. Go check it.`,
                        is_read: false,
                        userId: null, // System
                        courseId: null,
                        recipientId: job.userId
                    });

                    const populatedNotification = await admin_notifications.findOne({
                        where: { id: notification.id },
                        include: [
                            {
                                model: Users,
                                as: "user",
                                attributes: { exclude: ["password"] }
                            }
                        ]
                    });
                    const { sendUserNotification } = require('./socket');
                    sendUserNotification(job.userId, populatedNotification);
                } catch (notifErr) {
                    console.error(`Failed to create/send notification for expired job ${job.id}:`, notifErr.message);
                }
            }

            // Mark as notified
            await job.update({ expired_notified: true });
        }
        console.log(`Finished expired jobs check. Notified recruiters for ${expiredJobs.length} jobs.`);
    } catch (error) {
        console.error('Expired jobs check failed:', error.message);
    }
};

const startJobCron = () => {
    const isFirstInstance = process.env.NODE_APP_INSTANCE === undefined || process.env.NODE_APP_INSTANCE === '0';
    if (!isFirstInstance) {
        console.log(`[JobCron] Skipping job cron registration on PM2 instance ${process.env.NODE_APP_INSTANCE}`);
        return;
    }
    // Run daily at midnight: '0 0 * * *'
    cron.schedule('0 0 * * *', async () => {
        await runExpiredJobsJob();
    });
};

module.exports = { startJobCron, runExpiredJobsJob };
