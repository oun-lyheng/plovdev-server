const { admin_notifications, Users, courses } = require("../models");
const AppError = require("../utils/appError");

// GET ALL NOTIFICATIONS
const getNotifications = async (req, res) => {
    const { Op } = require("sequelize");
    const whereClause = {};
    if (req.user.role === 'admin') {
        whereClause[Op.or] = [
            { recipientId: req.user.id },
            {
                recipientId: null,
                [Op.or]: [
                    { courseId: null },
                    { '$course.teacherId$': { [Op.ne]: req.user.id } }
                ]
            }
        ];
    } else {
        whereClause.recipientId = req.user.id;
    }

    const notifications = await admin_notifications.findAll({
        where: whereClause,
        include: [
            {
                model: Users,
                as: "user",
                attributes: { exclude: ["password"] }
            },
            {
                model: courses,
                as: "course",
                attributes: ["id", "title_en", "price", "teacherId"]
            }
        ],
        order: [["createdAt", "DESC"]]
    });

    res.status(200).json({
        status: "success",
        message: "Notifications fetched successfully",
        data: notifications
    });
};

// MARK SINGLE NOTIFICATION AS READ
const markAsRead = async (req, res) => {
    const { notificationId } = req.params;

    const notification = await admin_notifications.findByPk(notificationId);

    if (!notification) {
        throw new AppError("Notification not found", 404);
    }

    if (req.user.role === 'admin') {
        if (notification.recipientId !== null && notification.recipientId !== req.user.id) {
            throw new AppError("Forbidden: You do not have permission to modify this notification", 403);
        }
    } else {
        if (notification.recipientId !== req.user.id) {
            throw new AppError("Forbidden: You do not have permission to modify this notification", 403);
        }
    }

    await notification.update({ is_read: true });

    const updatedNotification = await admin_notifications.findOne({
        where: { id: notification.id },
        include: [
            {
                model: Users,
                as: "user",
                attributes: { exclude: ["password"] }
            },
            {
                model: courses,
                as: "course",
                attributes: ["id", "title_en", "price", "teacherId"]
            }
        ]
    });

    res.status(200).json({
        status: "success",
        message: "Notification marked as read",
        data: updatedNotification
    });
};

// MARK ALL NOTIFICATIONS AS READ
const markAllAsRead = async (req, res) => {
    const { Op } = require("sequelize");
    const whereClause = { is_read: false };
    if (req.user.role === 'admin') {
        whereClause[Op.or] = [
            { recipientId: req.user.id },
            {
                recipientId: null,
                [Op.or]: [
                    { courseId: null },
                    { '$course.teacherId$': { [Op.ne]: req.user.id } }
                ]
            }
        ];
    } else {
        whereClause.recipientId = req.user.id;
    }

    const notificationsToMark = await admin_notifications.findAll({
        where: whereClause,
        include: req.user.role === 'admin' ? [
            {
                model: courses,
                as: "course",
                attributes: ["id", "teacherId"]
            }
        ] : [],
        attributes: ["id"]
    });

    const ids = notificationsToMark.map(n => n.id);
    if (ids.length > 0) {
        await admin_notifications.update(
            { is_read: true },
            { where: { id: { [Op.in]: ids } } }
        );
    }

    res.status(200).json({
        status: "success",
        message: "All notifications marked as read",
        data: null
    });
};

module.exports = {
    getNotifications,
    markAsRead,
    markAllAsRead
};
