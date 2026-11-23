const { z } = require('zod');
const projectService = require('../services/projectService');
const { AppError } = require('../middleware/errorHandler');

const listProjectsQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
});

const createProjectSchema = z.object({
  title: z.string().trim().min(2, 'Project title must be at least 2 characters').max(150),
  description: z.string().trim().max(5000).nullable().optional(),
  deadline: z.string().trim().nullable().optional(),
});

const updateProjectSchema = z.object({
  title: z.string().trim().min(2, 'Project title must be at least 2 characters').max(150).optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'ARCHIVED']).optional(),
  deadline: z.string().trim().nullable().optional(),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['LEADER', 'MEMBER']),
});

function parseUserIdParam(rawId) {
  const userId = Number(rawId);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new AppError('Invalid userId parameter', 400, 'INVALID_USER_ID');
  }
  return userId;
}

async function listProjects(req, res, next) {
  try {
    const filters = listProjectsQuerySchema.parse(req.query);
    const projects = await projectService.listUserProjects(req.user.id, filters);
    res.status(200).json(projects);
  } catch (err) {
    next(err);
  }
}

async function createProject(req, res, next) {
  try {
    const validated = createProjectSchema.parse(req.body);
    const project = await projectService.createProject(req.user.id, validated, req.ip);
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
}

async function getProjectById(req, res, next) {
  try {
    const project = await projectService.getProjectDetails(req.projectId, req.projectRole);
    res.status(200).json(project);
  } catch (err) {
    next(err);
  }
}

async function updateProject(req, res, next) {
  try {
    const validated = updateProjectSchema.parse(req.body);
    const updated = await projectService.updateProject(req.projectId, validated);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

async function deleteProject(req, res, next) {
  try {
    await projectService.deleteProject(req.projectId, req.user.id, req.ip);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function listMembers(req, res, next) {
  try {
    const members = await projectService.listProjectMembers(req.projectId);
    res.status(200).json(members);
  } catch (err) {
    next(err);
  }
}

async function updateMemberRole(req, res, next) {
  try {
    const targetUserId = parseUserIdParam(req.params.userId);
    const { role } = updateMemberRoleSchema.parse(req.body);
    const updatedMember = await projectService.updateMemberRole(
      req.projectId,
      targetUserId,
      role,
      req.user.id,
      req.ip
    );
    res.status(200).json(updatedMember);
  } catch (err) {
    next(err);
  }
}

async function removeMember(req, res, next) {
  try {
    const targetUserId = parseUserIdParam(req.params.userId);
    await projectService.removeMember(req.projectId, targetUserId, req.user.id, req.ip);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listProjects,
  createProject,
  getProjectById,
  updateProject,
  deleteProject,
  listMembers,
  updateMemberRole,
  removeMember,
};
