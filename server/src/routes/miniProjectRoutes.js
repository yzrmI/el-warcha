const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireProjectRole, requireMiniProjectRole } = require('../middleware/rbac');
const miniProjectController = require('../controllers/miniProjectController');

// Mounted at /api/projects
const projectMiniProjectRoutes = express.Router();

projectMiniProjectRoutes.get(
  '/:projectId/mini-projects',
  authenticate,
  requireProjectRole(['LEADER', 'MEMBER']),
  miniProjectController.listMiniProjects
);

projectMiniProjectRoutes.post(
  '/:projectId/mini-projects',
  authenticate,
  requireProjectRole(['LEADER']),
  miniProjectController.createMiniProject
);

// Mounted at /api/mini-projects
const miniProjectRoutes = express.Router();

miniProjectRoutes.patch(
  '/:id',
  authenticate,
  requireMiniProjectRole(['LEADER']),
  miniProjectController.updateMiniProject
);

miniProjectRoutes.delete(
  '/:id',
  authenticate,
  requireMiniProjectRole(['LEADER']),
  miniProjectController.deleteMiniProject
);

module.exports = {
  projectMiniProjectRoutes,
  miniProjectRoutes,
};
