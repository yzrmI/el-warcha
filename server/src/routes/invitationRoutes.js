const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireProjectRole } = require('../middleware/rbac');
const invitationController = require('../controllers/invitationController');

// Mounted at /api/projects
const projectInvitationRoutes = express.Router();

projectInvitationRoutes.get(
  '/:projectId/invitations',
  authenticate,
  requireProjectRole(['LEADER']),
  invitationController.listInvitations
);

projectInvitationRoutes.post(
  '/:projectId/invitations',
  authenticate,
  requireProjectRole(['LEADER']),
  invitationController.createInvitation
);

// Mounted at /api/invitations
const invitationRoutes = express.Router();

invitationRoutes.get('/:token', authenticate, invitationController.previewInvitation);
invitationRoutes.post('/:token/accept', authenticate, invitationController.acceptInvitation);
invitationRoutes.post('/:token/decline', authenticate, invitationController.declineInvitation);

module.exports = {
  projectInvitationRoutes,
  invitationRoutes,
};
