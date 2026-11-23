const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  requireProjectRole,
  requireTaskRole,
  requireTaskAssignee,
} = require('../middleware/rbac');
const taskController = require('../controllers/taskController');

// Mounted at /api/projects
const projectTaskRoutes = express.Router();

projectTaskRoutes.get(
  '/:projectId/tasks',
  authenticate,
  requireProjectRole(['LEADER', 'MEMBER']),
  taskController.listTasks
);

projectTaskRoutes.post(
  '/:projectId/tasks',
  authenticate,
  requireProjectRole(['LEADER']),
  taskController.createTask
);

// Mounted at /api/tasks
const taskRoutes = express.Router();

taskRoutes.get(
  '/:id',
  authenticate,
  requireTaskRole(['LEADER', 'MEMBER']),
  taskController.getTaskDetails
);

taskRoutes.patch(
  '/:id',
  authenticate,
  requireTaskRole(['LEADER']),
  taskController.updateTask
);

taskRoutes.delete(
  '/:id',
  authenticate,
  requireTaskRole(['LEADER']),
  taskController.deleteTask
);

taskRoutes.patch(
  '/:id/status',
  authenticate,
  requireTaskAssignee(),
  taskController.updateTaskStatus
);

module.exports = {
  projectTaskRoutes,
  taskRoutes,
};
