const { pool } = require('../config/db');
const { AppError } = require('./errorHandler');

function requireProjectRole(allowedRoles = ['LEADER', 'MEMBER']) {
  return async (req, res, next) => {
    try {
      const projectId = Number(req.params.projectId);

      if (!Number.isInteger(projectId) || projectId <= 0) {
        throw new AppError('Invalid projectId parameter', 400, 'INVALID_PROJECT_ID');
      }

      const [projectRows] = await pool.execute(
        'SELECT id FROM projects WHERE id = ?',
        [projectId]
      );

      if (projectRows.length === 0) {
        throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
      }

      const [memberRows] = await pool.execute(
        `SELECT role
         FROM project_members
         WHERE project_id = ? AND user_id = ?`,
        [projectId, req.user.id]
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

      req.projectId = projectId;
      req.projectRole = userRole;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { requireProjectRole };
