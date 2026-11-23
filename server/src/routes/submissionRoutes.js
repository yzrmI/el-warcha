const express = require('express');
const { authenticate } = require('../middleware/auth');
const {
  requireTaskRole,
  requireTaskAssignee,
  requireSubmissionRole,
} = require('../middleware/rbac');
const { upload } = require('../config/upload');
const submissionController = require('../controllers/submissionController');

// Mounted at /api/tasks
const taskSubmissionRoutes = express.Router();

taskSubmissionRoutes.get(
  '/:id/submissions',
  authenticate,
  requireTaskRole(['LEADER', 'MEMBER']),
  submissionController.listSubmissions
);

taskSubmissionRoutes.post(
  '/:id/submissions',
  authenticate,
  requireTaskAssignee(),
  upload.single('file'),
  submissionController.createSubmission
);

// Mounted at /api/submissions
const submissionRoutes = express.Router();

submissionRoutes.post(
  '/:id/review',
  authenticate,
  requireSubmissionRole(['LEADER']),
  submissionController.reviewSubmission
);

submissionRoutes.get(
  '/:id/file',
  authenticate,
  requireSubmissionRole(['LEADER', 'MEMBER']),
  submissionController.downloadSubmissionFile
);

module.exports = {
  taskSubmissionRoutes,
  submissionRoutes,
};
