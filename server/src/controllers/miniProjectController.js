const { z } = require('zod');
const miniProjectService = require('../services/miniProjectService');

const createMiniProjectSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title cannot be empty')
    .max(150, 'Title must be at most 150 characters'),
  description: z.string().trim().nullable().optional(),
  deadline: z.string().nullable().optional(),
});

const updateMiniProjectSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Title cannot be empty')
      .max(150, 'Title must be at most 150 characters')
      .optional(),
    description: z.string().trim().nullable().optional(),
    deadline: z.string().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

async function listMiniProjects(req, res, next) {
  try {
    const miniProjects = await miniProjectService.listProjectMiniProjects(req.projectId);
    res.status(200).json(miniProjects);
  } catch (err) {
    next(err);
  }
}

async function createMiniProject(req, res, next) {
  try {
    const payload = createMiniProjectSchema.parse(req.body || {});
    const miniProject = await miniProjectService.createMiniProject(
      req.projectId,
      req.user.id,
      payload
    );
    res.status(201).json(miniProject);
  } catch (err) {
    next(err);
  }
}

async function updateMiniProject(req, res, next) {
  try {
    const payload = updateMiniProjectSchema.parse(req.body || {});
    const updated = await miniProjectService.updateMiniProject(req.miniProjectId, payload);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

async function deleteMiniProject(req, res, next) {
  try {
    await miniProjectService.deleteMiniProject(req.miniProjectId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMiniProjects,
  createMiniProject,
  updateMiniProject,
  deleteMiniProject,
};
