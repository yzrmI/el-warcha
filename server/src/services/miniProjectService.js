const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { formatMysqlDatetime } = require('../utils/dateUtils');

function normalizeMiniProjectRow(row) {
  return {
    id: row.id,
    project_id: row.project_id,
    title: row.title,
    description: row.description,
    deadline: row.deadline,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    total_tasks: Number(row.total_tasks || 0),
    completed_tasks: Number(row.completed_tasks || 0),
    progress_percent: Number(row.progress_percent || 0),
  };
}

async function getMiniProjectById(miniProjectId) {
  const [rows] = await pool.execute(
    `SELECT
       mp.id,
       mp.project_id,
       mp.title,
       mp.description,
       mp.deadline,
       mp.created_by,
       mp.created_at,
       mp.updated_at,
       COUNT(t.id) AS total_tasks,
       COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS completed_tasks,
       COALESCE(
         ROUND((COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(t.id), 0)) * 100, 0),
         0
       ) AS progress_percent
     FROM mini_projects mp
     LEFT JOIN tasks t ON t.mini_project_id = mp.id
     WHERE mp.id = ?
     GROUP BY mp.id`,
    [miniProjectId]
  );

  if (rows.length === 0) {
    throw new AppError('Mini-project not found', 404, 'MINI_PROJECT_NOT_FOUND');
  }

  return normalizeMiniProjectRow(rows[0]);
}

async function listProjectMiniProjects(projectId) {
  const [rows] = await pool.execute(
    `SELECT
       mp.id,
       mp.project_id,
       mp.title,
       mp.description,
       mp.deadline,
       mp.created_by,
       mp.created_at,
       mp.updated_at,
       COUNT(t.id) AS total_tasks,
       COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS completed_tasks,
       COALESCE(
         ROUND((COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(t.id), 0)) * 100, 0),
         0
       ) AS progress_percent
     FROM mini_projects mp
     LEFT JOIN tasks t ON t.mini_project_id = mp.id
     WHERE mp.project_id = ?
     GROUP BY mp.id
     ORDER BY mp.created_at ASC`,
    [projectId]
  );

  return rows.map(normalizeMiniProjectRow);
}

async function createMiniProject(
  projectId,
  userId,
  { title, description = null, deadline = null }
) {
  const formattedDeadline = formatMysqlDatetime(deadline, 'deadline');

  const [result] = await pool.execute(
    `INSERT INTO mini_projects (project_id, title, description, deadline, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      projectId,
      title.trim(),
      description === null || description === '' ? null : description.trim(),
      formattedDeadline,
      userId,
    ]
  );

  return getMiniProjectById(result.insertId);
}

async function updateMiniProject(miniProjectId, updates) {
  const setClauses = [];
  const values = [];

  if (updates.title !== undefined) {
    setClauses.push('title = ?');
    values.push(updates.title.trim());
  }

  if (updates.description !== undefined) {
    setClauses.push('description = ?');
    values.push(
      updates.description === null || updates.description.trim() === ''
        ? null
        : updates.description.trim()
    );
  }

  if (updates.deadline !== undefined) {
    setClauses.push('deadline = ?');
    values.push(formatMysqlDatetime(updates.deadline, 'deadline'));
  }

  if (setClauses.length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'EMPTY_UPDATE');
  }

  values.push(miniProjectId);

  const [result] = await pool.execute(
    `UPDATE mini_projects
     SET ${setClauses.join(', ')}
     WHERE id = ?`,
    values
  );

  if (result.affectedRows === 0) {
    throw new AppError('Mini-project not found', 404, 'MINI_PROJECT_NOT_FOUND');
  }

  return getMiniProjectById(miniProjectId);
}

async function deleteMiniProject(miniProjectId) {
  const [result] = await pool.execute(
    'DELETE FROM mini_projects WHERE id = ?',
    [miniProjectId]
  );

  if (result.affectedRows === 0) {
    throw new AppError('Mini-project not found', 404, 'MINI_PROJECT_NOT_FOUND');
  }
}

module.exports = {
  getMiniProjectById,
  listProjectMiniProjects,
  createMiniProject,
  updateMiniProject,
  deleteMiniProject,
};
