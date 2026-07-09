const cron = require('node-cron');
const { Op } = require('sequelize');
const { sequelize, Users, courses, payments, TeacherPayout, user_profiles, admin_notifications } = require('../models');
const sendEmail = require('./sendEmail');
const { getAdminPayoutRequestNotificationEmail } = require('./emailTemplates');

/**
 * Common logic to calculate and create or update payout requests for a given date range.
 */
const calculatePayoutForPeriod = async (startDate, endDate) => {
    // Fetch all users who have the role of user and have created courses
    const teachers = await Users.findAll({
        where: {
            role: 'user',
            id: {
                [Op.in]: sequelize.literal('(SELECT DISTINCT "teacherId" FROM "courses")')
            }
        }
    });

    for (const teacher of teachers) {
        // Find all courses owned by this teacher
        const teacherCourses = await courses.findAll({
            where: { teacherId: teacher.id },
            attributes: ['id']
        });
        const courseIds = teacherCourses.map(c => c.id);

        if (courseIds.length === 0) continue;

        // Sum approved payments for these courses during the specified period
        const totalPayments = await payments.sum('amount', {
            where: {
                courseId: { [Op.in]: courseIds },
                status: 'APPROVED',
                paid_at: {
                    [Op.between]: [startDate, endDate]
                }
            }
        });

        const totalCommission = await payments.sum('commission', {
            where: {
                courseId: { [Op.in]: courseIds },
                status: 'APPROVED',
                paid_at: {
                    [Op.between]: [startDate, endDate]
                }
            }
        });

        const totalPayout = await payments.sum('teacherPayout', {
            where: {
                courseId: { [Op.in]: courseIds },
                status: 'APPROVED',
                paid_at: {
                    [Op.between]: [startDate, endDate]
                }
            }
        });

        const netPayout = totalPayout ? parseFloat(totalPayout) : 0.00;

        if (netPayout > 0) {
            // Check if any active PENDING or Processing payout request already exists for this teacher
            const existingPayout = await TeacherPayout.findOne({
                where: {
                    teacherId: teacher.id,
                    status: { [Op.in]: ['PENDING', 'Processing'] }
                }
            });

            if (!existingPayout) {
                const profile = await user_profiles.findOne({ where: { userId: teacher.id } });
                
                // Create payout record
                const payout = await TeacherPayout.create({
                    periodMonth: startDate,
                    totalEarned: totalPayments ? parseFloat(totalPayments) : 0.00,
                    commissionDeducted: totalCommission ? parseFloat(totalCommission) : 0.00,
                    netPayout,
                    status: 'PENDING',
                    payment_method: profile?.payoutAccount || 'ABA',
                    teacherId: teacher.id
                });

                // Create Admin Notification
                const adminNotification = await admin_notifications.create({
                    title: "Monthly Payout Request",
                    message: `Payout request of $${netPayout.toFixed(2)} generated automatically for instructor ${teacher.fullName}.`,
                    is_read: false,
                    userId: teacher.id,
                    courseId: courseIds[0]
                });

                try {
                    const populatedNotification = await admin_notifications.findOne({
                        where: { id: adminNotification.id },
                        include: [
                            {
                                model: Users,
                                as: "user",
                                attributes: { exclude: ["password"] }
                            },
                            {
                                model: courses,
                                as: "course",
                                attributes: ["id", "title_en", "price"]
                            }
                        ]
                    });
                    const { sendAdminNotification } = require('./socket');
                    sendAdminNotification(populatedNotification);
                } catch (err) {
                    console.error("Failed to emit payout notification socket event:", err.message);
                }

                // Send email to all admins
                const admins = await Users.findAll({ where: { role: 'admin' } });
                for (const admin of admins) {
                    if (admin.email) {
                        try {
                            await sendEmail(
                                admin.email,
                                `PlovDev - Automatic Payout Request Generated (#REQ-${payout.id})`,
                                getAdminPayoutRequestNotificationEmail(admin.fullName, teacher.fullName, netPayout)
                            );
                        } catch (emailErr) {
                            console.error(`Failed to send payout email to admin ${admin.email}:`, emailErr.message);
                        }
                    }
                }
            } else if (existingPayout.status === 'PENDING') {
                // Update the existing PENDING payout with current amounts
                existingPayout.totalEarned = totalPayments ? parseFloat(totalPayments) : 0.00;
                existingPayout.commissionDeducted = totalCommission ? parseFloat(totalCommission) : 0.00;
                existingPayout.netPayout = netPayout;
                await existingPayout.save();
            }
        }
    }
};

/**
 * Runs the payout generation logic for the previous month and the current month.
 */
const runPayoutsCalculationJob = async () => {
    console.log('Running teacher payout generation job...');
    try {
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth();

        // 1. Calculate for the previous month
        const prevMonthStart = new Date(year, month - 1, 1, 0, 0, 0, 0);
        const prevMonthEnd = new Date(year, month, 0, 23, 59, 59, 999);
        await calculatePayoutForPeriod(prevMonthStart, prevMonthEnd);

        // 2. Calculate for the current month (up to current time)
        const currentMonthStart = new Date(year, month, 1, 0, 0, 0, 0);
        const currentMonthEnd = now;
        await calculatePayoutForPeriod(currentMonthStart, currentMonthEnd);

        console.log('Finished teacher payout generation job.');
    } catch (error) {
        console.error('Payout calculation job failed:', error.message);
    }
};

/**
 * Scheduled task to automatically calculate teacher payouts.
 * Runs on the 1st of every month at 00:00 (midnight).
 */
const startPayoutCron = () => {
    const isFirstInstance = process.env.NODE_APP_INSTANCE === undefined || process.env.NODE_APP_INSTANCE === '0';
    if (!isFirstInstance) {
        console.log(`[PayoutCron] Skipping payout cron registration on PM2 instance ${process.env.NODE_APP_INSTANCE}`);
        return;
    }
    cron.schedule('0 0 1 * *', async () => {
        await runPayoutsCalculationJob();
    });
};

module.exports = { startPayoutCron, runPayoutsCalculationJob };
