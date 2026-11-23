const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireProjectRole } = require('../middleware/rbac');
const projectController = require('../controllers/projectController');

const router = express.Router();

// Every /api/projects route requires a valid JWT
router.use(authenticate);

// Project collection
router.get('/', projectController.listProjects);
router.post('/', projectController.createProject);

// Single project (member/leader can read; leader only can modify/delete)
router.get('/:projectId', requireProjectRole(['LEADER', 'MEMBER']), projectController.getProjectById);
router.patch('/:projectId', requireProjectRole(['LEADER']), projectController.updateProject);
router.delete('/:projectId', requireProjectRole(['LEADER']), projectController.deleteProject);

// Project members (member/leader can list; leader only can change roles/remove)
router.get('/:projectId/members', requireProjectRole(['LEADER', 'MEMBER']), projectController.listMembers);
router.patch('/:projectId/members/:userId', requireProjectRole(['LEADER']), projectController.updateMemberRole);
router.delete('/:projectId/members/:userId', requireProjectRole(['LEADER']), projectController.removeMember);

module.exports = router;
