const express = require('express');
const { authenticate } = require('../middleware/auth');
const notificationController = require('../controllers/notificationController');

// Mounted at /api/notifications
const notificationRoutes = express.Router();

notificationRoutes.get('/', authenticate, notificationController.listNotifications);
notificationRoutes.get('/stream', authenticate, notificationController.stream);
notificationRoutes.patch('/:id/read', authenticate, notificationController.markAsRead);

module.exports = notificationRoutes;
