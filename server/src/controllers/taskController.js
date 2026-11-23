const { z } = require('zod');
const taskService = require('../services/taskService');

const listTasksQuerySchema = z.object({
  mini_project_id: z.preprocess(
    (val) => (val === '' || val === undefined ? undefined : val),
    z.coerce.number().int().positive('mini_project_id must be a positive integer').optional()
  ),
  assignee_id: z.preprocess(
    (val) => (val === '' || val === undefined ? undefined : val),
    z.coerce.number().int().positive('assignee_id must be a positive integer').optional()
  ),
  status: z.preprocess(
    (val) => (val === '' || val === undefined ? undefined : val),
    z.enum(['TODO', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED']).optional()
  ),
  search: z.string().trim().optional(),
});

const createTaskSchema = z.object({
  mini_project_id: z.preprocess(
    (val) => (val === '' || val === undefined ? null : val),
    z.coerce.number().int().positive('mini_project_id must be a positive integer').nullable()
  ),
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title cannot be empty')
    .max(180, 'Title must be at most 180 characters'),
  description: z.string().trim().nullable().optional(),
  assignee_id: z.coerce
    .number({ required_error: 'assignee_id is required' })
    .int()
    .positive('assignee_id must be a positive integer'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('MEDIUM'),
  deadline: z
    .string({ required_error: 'Deadline is required' })
    .trim()
    .min(1, 'Deadline is required'),
});

const updateTaskSchema = z
  .object({
    mini_project_id: z.preprocess(
      (val) => (val === '' ? null : val),
      z.coerce
        .number()
        .int()
        .positive('mini_project_id must be a positive integer')
        .nullable()
        .optional()
    ),
    title: z
      .string()
      .trim()
      .min(1, 'Title cannot be empty')
      .max(180, 'Title must be at most 180 characters')
      .optional(),
    description: z.string().trim().nullable().optional(),
    assignee_id: z.coerce
      .number()
      .int()
      .positive('assignee_id must be a positive integer')
      .optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    deadline: z.string().trim().min(1, 'Deadline cannot be empty').optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

const updateTaskStatusSchema = z.object({
  status: z.enum(['TODO', 'IN_PROGRESS'], {
    errorMap: () => ({ message: 'Status must be either TODO or IN_PROGRESS' }),
  }),
});

async function listTasks(req, res, next) {
  try {
    const filters = listTasksQuerySchema.parse(req.query || {});
    const tasks = await taskService.listProjectTasks(req.projectId, filters);
    res.status(200).json(tasks);
  } catch (err) {
    next(err);
  }
}

async function createTask(req, res, next) {
  try {
    const payload = createTaskSchema.parse(req.body || {});
    const task = await taskService.createTask(req.projectId, req.user.id, payload);
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
}

async function getTaskDetails(req, res, next) {
  try {
    const task = await taskService.getTaskWithSubmissions(req.taskId);
    res.status(200).json(task);
  } catch (err) {
    next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const payload = updateTaskSchema.parse(req.body || {});
    const updated = await taskService.updateTask(req.taskId, req.projectId, payload);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

async function deleteTask(req, res, next) {
  try {
    await taskService.deleteTask(req.taskId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function updateTaskStatus(req, res, next) {
  try {
    const { status } = updateTaskStatusSchema.parse(req.body || {});
    const updated = await taskService.updateTaskStatusByAssignee(req.taskId, status);
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTasks,
  createTask,
  getTaskDetails,
  updateTask,
  deleteTask,
  updateTaskStatus,
};
