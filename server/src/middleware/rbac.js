const { pool } = require('../config/db');
const { AppError } = require('./errorHandler');

/**
 * Parses and validates a positive integer route parameter (e.g., :projectId or :id).
 */
function parsePositiveInt(rawValue, paramName, errorCode) {
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new AppError(`Invalid ${paramName} parameter`, 400, errorCode);
  }
  return parsed;
}

/**
 * Reusable helper: verifies that a user belongs to a project and holds one of allowedRoles.
 * Returns the user's role ('LEADER' or 'MEMBER') in that project.
 */
async function assertProjectMembership(projectId, userId, allowedRoles = ['LEADER', 'MEMBER']) {
  const [memberRows] = await pool.execute(
    `SELECT role
     FROM project_members
     WHERE project_id = ? AND user_id = ?`,
    [projectId, userId]
  );

  if (memberRows.length === 0) {
    throw new AppError('You do not have access to this project', 403, 'FORBIDDEN');
  }

  const userRole = memberRows[0].role;

  if (allowedRoles.length > 0 && !allowedRoles.includes(userRole)) {
    throw new AppError(
      'You do not have permission to perform this action on this project',
      403,
      'INSUFFICIENT_ROLE'
    );
  }

  return userRole;
}

/**
 * Middleware for routes containing :projectId (e.g., /api/projects/:projectId/...).
 */
function requireProjectRole(allowedRoles = ['LEADER', 'MEMBER']) {
  return async (req, res, next) => {
    try {
      const projectId = parsePositiveInt(req.params.projectId, 'projectId', 'INVALID_PROJECT_ID');

      const [projectRows] = await pool.execute(
        'SELECT id FROM projects WHERE id = ?',
        [projectId]
      );

      if (projectRows.length === 0) {
        throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
      }

      const userRole = await assertProjectMembership(projectId, req.user.id, allowedRoles);

      req.projectId = projectId;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware for standalone mini-project routes without :projectId (e.g., /api/mini-projects/:id).
 * Resolves mini_projects.project_id first, then enforces per-project RBAC.
 */
function requireMiniProjectRole(allowedRoles = ['LEADER', 'MEMBER']) {
  return async (req, res, next) => {
    try {
      const miniProjectId = parsePositiveInt(req.params.id, 'id', 'INVALID_MINI_PROJECT_ID');

      const [rows] = await pool.execute(
        `SELECT id, project_id, title
         FROM mini_projects
         WHERE id = ?`,
        [miniProjectId]
      );

      if (rows.length === 0) {
        throw new AppError('Mini-project not found', 404, 'MINI_PROJECT_NOT_FOUND');
      }

      const miniProject = rows[0];
      const userRole = await assertProjectMembership(
        miniProject.project_id,
        req.user.id,
        allowedRoles
      );

      req.miniProjectId = miniProject.id;
      req.projectId = miniProject.project_id;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware for standalone task routes without :projectId (e.g., /api/tasks/:id).
 * Resolves tasks.project_id first, then enforces per-project RBAC.
 */
function requireTaskRole(allowedRoles = ['LEADER', 'MEMBER']) {
  return async (req, res, next) => {
    try {
      const taskId = parsePositiveInt(req.params.id, 'id', 'INVALID_TASK_ID');

      const [rows] = await pool.execute(
        `SELECT id, project_id, mini_project_id, assignee_id, status
         FROM tasks
         WHERE id = ?`,
        [taskId]
      );

      if (rows.length === 0) {
        throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
      }

      const task = rows[0];
      const userRole = await assertProjectMembership(task.project_id, req.user.id, allowedRoles);

      req.taskId = task.id;
      req.task = task;
      req.projectId = task.project_id;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware for assignee-only task actions (e.g., PATCH /api/tasks/:id/status,
 * and Day 4 POST /api/tasks/:id/submissions).
 * Verifies the user is still a member of the task's project AND is the single assignee.
 */
function requireTaskAssignee() {
  return async (req, res, next) => {
    try {
      const taskId = parsePositiveInt(req.params.id, 'id', 'INVALID_TASK_ID');

      const [rows] = await pool.execute(
        `SELECT id, project_id, mini_project_id, assignee_id, status
         FROM tasks
         WHERE id = ?`,
        [taskId]
      );

      if (rows.length === 0) {
        throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
      }

      const task = rows[0];

      // Ensure the user still belongs to the project (blocks removed members)
      const userRole = await assertProjectMembership(task.project_id, req.user.id, [
        'LEADER',
        'MEMBER',
      ]);

      if (Number(task.assignee_id) !== Number(req.user.id)) {
        throw new AppError(
          'Only the assigned member can perform this action on this task',
          403,
          'NOT_TASK_ASSIGNEE'
        );
      }

      req.taskId = task.id;
      req.task = task;
      req.projectId = task.project_id;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware for standalone submission routes without :projectId
 * (e.g., POST /api/submissions/:id/review).
 * Resolves submissions -> tasks.project_id first, then enforces per-project RBAC.
 */
function requireSubmissionRole(allowedRoles = ['LEADER']) {
  return async (req, res, next) => {
    try {
      const submissionId = parsePositiveInt(req.params.id, 'id', 'INVALID_SUBMISSION_ID');

      const [rows] = await pool.execute(
        `SELECT
           s.id,
           s.task_id,
           s.submitted_by,
           s.status,
           t.project_id,
           t.title AS task_title,
           t.assignee_id
         FROM submissions s
         INNER JOIN tasks t ON t.id = s.task_id
         WHERE s.id = ?`,
        [submissionId]
      );

      if (rows.length === 0) {
        throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
      }

      const submission = rows[0];
      const userRole = await assertProjectMembership(
        submission.project_id,
        req.user.id,
        allowedRoles
      );

      req.submissionId = submission.id;
      req.submission = submission;
      req.projectId = submission.project_id;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  parsePositiveInt,
  assertProjectMembership,
  requireProjectRole,
  requireMiniProjectRole,
  requireTaskRole,
  requireTaskAssignee,
  requireSubmissionRole,
};
