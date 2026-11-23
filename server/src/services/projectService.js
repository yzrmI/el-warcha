const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('./auditService');

function formatMysqlDatetime(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError('Invalid deadline date-time format', 400, 'INVALID_DATETIME');
  }

  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function normalizeProgressRow(row) {
  return {
    ...row,
    total_tasks: Number(row.total_tasks || 0),
    completed_tasks: Number(row.completed_tasks || 0),
    progress_percent: Number(row.progress_percent || 0),
  };
}

async function listUserProjects(userId, { search, status } = {}) {
  const conditions = [];
  const params = [userId];

  if (status) {
    conditions.push('p.status = ?');
    params.push(status);
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(p.title LIKE ? OR p.description LIKE ?)');
    params.push(pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [rows] = await pool.execute(
    `SELECT
       p.id,
       p.title,
       p.description,
       p.status,
       p.deadline,
       p.created_by,
       p.created_at,
       p.updated_at,
       pm.role,
       COUNT(t.id) AS total_tasks,
       COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS completed_tasks,
       COALESCE(
         ROUND((COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(t.id), 0)) * 100, 0),
         0
       ) AS progress_percent
     FROM projects p
     INNER JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
     LEFT JOIN tasks t ON t.project_id = p.id
     ${whereClause}
     GROUP BY p.id, pm.role
     ORDER BY p.created_at DESC`,
    params
  );

  return rows.map(normalizeProgressRow);
}

async function createProject(userId, { title, description = null, deadline = null }, ipAddress) {
  const formattedDeadline = formatMysqlDatetime(deadline);
  const connection = await pool.getConnection();
  let projectId;

  try {
    await connection.beginTransaction();

    const [projectResult] = await connection.execute(
      `INSERT INTO projects (title, description, deadline, created_by)
       VALUES (?, ?, ?, ?)`,
      [title.trim(), description ? description.trim() : null, formattedDeadline, userId]
    );

    projectId = projectResult.insertId;

    await connection.execute(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES (?, ?, 'LEADER')`,
      [projectId, userId]
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    user_id: userId,
    action: 'PROJECT_CREATE',
    entity_type: 'PROJECT',
    entity_id: projectId,
    details: { title: title.trim() },
    ip_address: ipAddress,
  });

  const [rows] = await pool.execute(
    `SELECT id, title, description, status, deadline, created_by, created_at, updated_at
     FROM projects
     WHERE id = ?`,
    [projectId]
  );

  return {
    ...rows[0],
    role: 'LEADER',
    total_tasks: 0,
    completed_tasks: 0,
    progress_percent: 0,
  };
}

async function listProjectMembers(projectId) {
  const [rows] = await pool.execute(
    `SELECT
       pm.user_id,
       u.full_name,
       u.email,
       u.avatar_url,
       pm.role,
       pm.joined_at
     FROM project_members pm
     INNER JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = ?
     ORDER BY FIELD(pm.role, 'LEADER', 'MEMBER'), pm.joined_at ASC`,
    [projectId]
  );

  return rows;
}

async function getProjectDetails(projectId, currentUserRole) {
  const [projectRows] = await pool.execute(
    `SELECT
       p.id,
       p.title,
       p.description,
       p.status,
       p.deadline,
       p.created_by,
       p.created_at,
       p.updated_at,
       COUNT(t.id) AS total_tasks,
       COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS completed_tasks,
       COALESCE(
         ROUND((COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(t.id), 0)) * 100, 0),
         0
       ) AS progress_percent
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id
     WHERE p.id = ?
     GROUP BY p.id`,
    [projectId]
  );

  if (projectRows.length === 0) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  const members = await listProjectMembers(projectId);

  const [miniProjectRows] = await pool.execute(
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

  return {
    ...normalizeProgressRow(projectRows[0]),
    role: currentUserRole,
    members,
    mini_projects: miniProjectRows.map(normalizeProgressRow),
  };
}

async function updateProject(projectId, updates) {
  const setClauses = [];
  const values = [];

  if (updates.title !== undefined) {
    setClauses.push('title = ?');
    values.push(updates.title.trim());
  }

  if (updates.description !== undefined) {
    setClauses.push('description = ?');
    values.push(updates.description === null ? null : updates.description.trim());
  }

  if (updates.status !== undefined) {
    setClauses.push('status = ?');
    values.push(updates.status);
  }

  if (updates.deadline !== undefined) {
    setClauses.push('deadline = ?');
    values.push(formatMysqlDatetime(updates.deadline));
  }

  if (setClauses.length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'EMPTY_UPDATE');
  }

  values.push(projectId);

  await pool.execute(
    `UPDATE projects SET ${setClauses.join(', ')} WHERE id = ?`,
    values
  );

  const [rows] = await pool.execute(
    `SELECT
       p.id,
       p.title,
       p.description,
       p.status,
       p.deadline,
       p.created_by,
       p.created_at,
       p.updated_at,
       COUNT(t.id) AS total_tasks,
       COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS completed_tasks,
       COALESCE(
         ROUND((COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(t.id), 0)) * 100, 0),
         0
       ) AS progress_percent
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id
     WHERE p.id = ?
     GROUP BY p.id`,
    [projectId]
  );

  return normalizeProgressRow(rows[0]);
}

async function deleteProject(projectId, actorUserId, ipAddress) {
  const [result] = await pool.execute('DELETE FROM projects WHERE id = ?', [projectId]);

  if (result.affectedRows === 0) {
    throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  }

  await logAudit({
    user_id: actorUserId,
    action: 'PROJECT_DELETE',
    entity_type: 'PROJECT',
    entity_id: projectId,
    details: null,
    ip_address: ipAddress,
  });
}

async function countProjectLeaders(projectId) {
  const [rows] = await pool.execute(
    `SELECT COUNT(*) AS leader_count
     FROM project_members
     WHERE project_id = ? AND role = 'LEADER'`,
    [projectId]
  );
  return Number(rows[0].leader_count);
}

async function updateMemberRole(projectId, targetUserId, newRole, actorUserId, ipAddress) {
  const [existingRows] = await pool.execute(
    `SELECT role
     FROM project_members
     WHERE project_id = ? AND user_id = ?`,
    [projectId, targetUserId]
  );

  if (existingRows.length === 0) {
    throw new AppError('Member not found in this project', 404, 'MEMBER_NOT_FOUND');
  }

  const previousRole = existingRows[0].role;

  if (previousRole === 'LEADER' && newRole === 'MEMBER') {
    const leaderCount = await countProjectLeaders(projectId);
    if (leaderCount <= 1) {
      throw new AppError(
        'Cannot demote the last leader of the project',
        400,
        'LAST_LEADER_REQUIRED'
      );
    }
  }

  await pool.execute(
    `UPDATE project_members
     SET role = ?
     WHERE project_id = ? AND user_id = ?`,
    [newRole, projectId, targetUserId]
  );

  if (previousRole !== newRole) {
    await logAudit({
      user_id: actorUserId,
      action: 'ROLE_CHANGE',
      entity_type: 'PROJECT_MEMBER',
      entity_id: projectId,
      details: {
        target_user_id: targetUserId,
        previous_role: previousRole,
        new_role: newRole,
      },
      ip_address: ipAddress,
    });
  }

  const [updatedRows] = await pool.execute(
    `SELECT
       pm.user_id,
       u.full_name,
       u.email,
       u.avatar_url,
       pm.role,
       pm.joined_at
     FROM project_members pm
     INNER JOIN users u ON u.id = pm.user_id
     WHERE pm.project_id = ? AND pm.user_id = ?`,
    [projectId, targetUserId]
  );

  return updatedRows[0];
}

async function removeMember(projectId, targetUserId, actorUserId, ipAddress) {
  const [existingRows] = await pool.execute(
    `SELECT role
     FROM project_members
     WHERE project_id = ? AND user_id = ?`,
    [projectId, targetUserId]
  );

  if (existingRows.length === 0) {
    throw new AppError('Member not found in this project', 404, 'MEMBER_NOT_FOUND');
  }

  if (existingRows[0].role === 'LEADER') {
    const leaderCount = await countProjectLeaders(projectId);
    if (leaderCount <= 1) {
      throw new AppError(
        'Cannot remove the last leader of the project',
        400,
        'LAST_LEADER_REQUIRED'
      );
    }
  }

  await pool.execute(
    `DELETE FROM project_members
     WHERE project_id = ? AND user_id = ?`,
    [projectId, targetUserId]
  );

  await logAudit({
    user_id: actorUserId,
    action: 'MEMBER_REMOVE',
    entity_type: 'PROJECT_MEMBER',
    entity_id: projectId,
    details: { removed_user_id: targetUserId },
    ip_address: ipAddress,
  });
}

module.exports = {
  listUserProjects,
  createProject,
  getProjectDetails,
  updateProject,
  deleteProject,
  listProjectMembers,
  updateMemberRole,
  removeMember,
};
