const express = require('express');
const { authenticate } = require('../middleware/auth');
const dashboardController = require('../controllers/dashboardController');

// Mounted at /api/dashboard
const dashboardRoutes = express.Router();

dashboardRoutes.get('/', authenticate, dashboardController.getDashboard);

module.exports = dashboardRoutes;
