const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { formatMysqlDatetime } = require('../utils/dateUtils');
const { createNotification } = require('../utils/notificationHelper');
const realtimeService = require('./realtimeService');

const TASK_BASE_SELECT = `
  SELECT
    t.id,
    t.project_id,
    t.mini_project_id,
    mp.title AS mini_project_title,
    t.title,
    t.description,
    t.assignee_id,
    assignee.full_name AS assignee_name,
    assignee.email AS assignee_email,
    assignee.avatar_url AS assignee_avatar_url,
    t.created_by,
    creator.full_name AS creator_name,
    t.status,
    t.priority,
    t.deadline,
    t.created_at,
    t.updated_at
  FROM tasks t
  INNER JOIN users assignee ON assignee.id = t.assignee_id
  INNER JOIN users creator ON creator.id = t.created_by
  LEFT JOIN mini_projects mp ON mp.id = t.mini_project_id
`;

async function assertAssigneeIsProjectMember(projectId, assigneeId) {
  const [rows] = await pool.execute(
    `SELECT id
     FROM project_members
     WHERE project_id = ? AND user_id = ?`,
    [projectId, assigneeId]
  );

  if (rows.length === 0) {
    throw new AppError(
      'Assignee must be an active member of this project',
      400,
      'ASSIGNEE_NOT_PROJECT_MEMBER'
    );
  }
}

async function assertMiniProjectBelongsToProject(projectId, miniProjectId) {
  if (miniProjectId === null || miniProjectId === undefined) {
    return;
  }

  const [rows] = await pool.execute(
    `SELECT id
     FROM mini_projects
     WHERE id = ? AND project_id = ?`,
    [miniProjectId, projectId]
  );

  if (rows.length === 0) {
    throw new AppError(
      'Mini-project does not exist in this project',
      400,
      'INVALID_MINI_PROJECT'
    );
  }
}

async function getTaskRowById(taskId) {
  const [rows] = await pool.execute(
    `${TASK_BASE_SELECT}
     WHERE t.id = ?`,
    [taskId]
  );

  if (rows.length === 0) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  return rows[0];
}

async function listProjectTasks(projectId, { mini_project_id, assignee_id, status, search } = {}) {
  const conditions = ['t.project_id = ?'];
  const params = [projectId];

  if (mini_project_id !== undefined) {
    conditions.push('t.mini_project_id = ?');
    params.push(mini_project_id);
  }

  if (assignee_id !== undefined) {
    conditions.push('t.assignee_id = ?');
    params.push(assignee_id);
  }

  if (status !== undefined) {
    conditions.push('t.status = ?');
    params.push(status);
  }

  if (search && search.trim()) {
    const pattern = `%${search.trim()}%`;
    conditions.push('(t.title LIKE ? OR t.description LIKE ?)');
    params.push(pattern, pattern);
  }

  const [rows] = await pool.execute(
    `${TASK_BASE_SELECT}
     WHERE ${conditions.join(' AND ')}
     ORDER BY t.deadline ASC, t.created_at DESC`,
    params
  );

  return rows;
}

async function createTask(
  projectId,
  creatorUserId,
  {
    mini_project_id = null,
    title,
    description = null,
    assignee_id,
    priority = 'MEDIUM',
    deadline,
  }
) {
  const formattedDeadline = formatMysqlDatetime(deadline, 'deadline');
  if (!formattedDeadline) {
    throw new AppError('Task deadline is required', 400, 'DEADLINE_REQUIRED');
  }

  await assertAssigneeIsProjectMember(projectId, assignee_id);
  await assertMiniProjectBelongsToProject(projectId, mini_project_id);

  const [result] = await pool.execute(
    `INSERT INTO tasks (
       project_id,
       mini_project_id,
       title,
       description,
       assignee_id,
       created_by,
       status,
       priority,
       deadline
     )
     VALUES (?, ?, ?, ?, ?, ?, 'TODO', ?, ?)`,
    [
      projectId,
      mini_project_id,
      title.trim(),
      description === null || description === '' ? null : description.trim(),
      assignee_id,
      creatorUserId,
      priority,
      formattedDeadline,
    ]
  );

  if (Number(assignee_id) !== Number(creatorUserId)) {
    await createNotification({
      user_id: assignee_id,
      type: 'TASK_ASSIGNED',
      title: `New task assigned: "${title.trim()}"`,
      message: `You have been assigned to task "${title.trim()}" (priority: ${priority}).`,
      reference_id: result.insertId,
    });
  }

  const createdTask = await getTaskRowById(result.insertId);
  realtimeService.broadcastToProject(projectId, 'workspace:update', {
    entity: 'task',
    action: 'created',
    taskId: createdTask.id,
  });
  return createdTask;
}

async function getTaskWithSubmissions(taskId) {
  const task = await getTaskRowById(taskId);

  const [submissions] = await pool.execute(
    `SELECT
       s.id,
       s.task_id,
       s.submitted_by,
       submitter.full_name AS submitted_by_name,
       s.comment,
       s.link_url,
       s.file_path,
       s.status,
       s.reviewed_by,
       reviewer.full_name AS reviewed_by_name,
       s.review_comment,
       s.reviewed_at,
       s.created_at
     FROM submissions s
     INNER JOIN users submitter ON submitter.id = s.submitted_by
     LEFT JOIN users reviewer ON reviewer.id = s.reviewed_by
     WHERE s.task_id = ?
     ORDER BY s.created_at ASC, s.id ASC`,
    [taskId]
  );

  return {
    ...task,
    submissions,
  };
}

async function updateTask(taskId, projectId, updates) {
  const [existingRows] = await pool.execute(
    `SELECT id, assignee_id, title
     FROM tasks
     WHERE id = ?`,
    [taskId]
  );

  if (existingRows.length === 0) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  const previousTask = existingRows[0];

  const setClauses = [];
  const values = [];

  if (updates.mini_project_id !== undefined) {
    await assertMiniProjectBelongsToProject(projectId, updates.mini_project_id);
    setClauses.push('mini_project_id = ?');
    values.push(updates.mini_project_id);
  }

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

  if (updates.assignee_id !== undefined) {
    await assertAssigneeIsProjectMember(projectId, updates.assignee_id);
    setClauses.push('assignee_id = ?');
    values.push(updates.assignee_id);
  }

  if (updates.priority !== undefined) {
    setClauses.push('priority = ?');
    values.push(updates.priority);
  }

  if (updates.deadline !== undefined) {
    const formattedDeadline = formatMysqlDatetime(updates.deadline, 'deadline');
    if (!formattedDeadline) {
      throw new AppError('Task deadline cannot be empty', 400, 'DEADLINE_REQUIRED');
    }
    setClauses.push('deadline = ?');
    values.push(formattedDeadline);
  }

  if (setClauses.length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'EMPTY_UPDATE');
  }

  values.push(taskId);

  const [result] = await pool.execute(
    `UPDATE tasks
     SET ${setClauses.join(', ')}
     WHERE id = ?`,
    values
  );

  if (result.affectedRows === 0) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  const updatedTask = await getTaskRowById(taskId);

  if (
    updates.assignee_id !== undefined &&
    Number(updates.assignee_id) !== Number(previousTask.assignee_id)
  ) {
    await createNotification({
      user_id: updatedTask.assignee_id,
      type: 'TASK_ASSIGNED',
      title: `Task reassigned to you: "${updatedTask.title}"`,
      message: `You are now assigned to task "${updatedTask.title}" (priority: ${updatedTask.priority}).`,
      reference_id: updatedTask.id,
    });
  }

  realtimeService.broadcastToProject(projectId, 'workspace:update', {
    entity: 'task',
    action: 'updated',
    taskId: updatedTask.id,
  });

  return updatedTask;
}

async function deleteTask(taskId) {
  const [existingRows] = await pool.execute('SELECT project_id FROM tasks WHERE id = ?', [taskId]);
  const [result] = await pool.execute('DELETE FROM tasks WHERE id = ?', [taskId]);

  if (result.affectedRows === 0) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  if (existingRows[0]?.project_id) {
    realtimeService.broadcastToProject(existingRows[0].project_id, 'workspace:update', {
      entity: 'task',
      action: 'deleted',
      taskId,
    });
  }
}

async function updateTaskStatusByAssignee(taskId, nextStatus) {
  const [rows] = await pool.execute(
    `SELECT id, project_id, status
     FROM tasks
     WHERE id = ?`,
    [taskId]
  );

  if (rows.length === 0) {
    throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
  }

  const currentStatus = rows[0].status;

  // Enforce state machine: assignees cannot toggle once SUBMITTED or COMPLETED
  if (currentStatus === 'SUBMITTED' || currentStatus === 'COMPLETED') {
    throw new AppError(
      `Cannot manually change task status while it is ${currentStatus}`,
      409,
      'TASK_STATUS_LOCKED'
    );
  }

  await pool.execute(
    `UPDATE tasks
     SET status = ?
     WHERE id = ?`,
    [nextStatus, taskId]
  );

  const updatedTask = await getTaskRowById(taskId);
  realtimeService.broadcastToProject(rows[0].project_id, 'workspace:update', {
    entity: 'task',
    action: 'status_updated',
    taskId: updatedTask.id,
  });
  return updatedTask;
}

module.exports = {
  listProjectTasks,
  createTask,
  getTaskWithSubmissions,
  updateTask,
  deleteTask,
  updateTaskStatusByAssignee,
};
