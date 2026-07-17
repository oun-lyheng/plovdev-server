const express = require('express');
const router = express.Router();
const { getNotifications, markAsRead, markAllAsRead } = require('../controller/AdminNotification.controller');
const { authenticateToken } = require('../middlewares/authMiddleware');

router.get('/', authenticateToken, /* #swagger.tags = ['Admin Notification'] */ getNotifications);
router.patch('/read-all', authenticateToken, /* #swagger.tags = ['Admin Notification'] */ markAllAsRead);
router.patch('/:notificationId/read', authenticateToken, /* #swagger.tags = ['Admin Notification'] */ markAsRead);

module.exports = router;
