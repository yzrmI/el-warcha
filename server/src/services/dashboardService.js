const { pool } = require('../config/db');

function normalizeActiveProjectRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    deadline: row.deadline,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    role: row.role,
    total_tasks: Number(row.total_tasks || 0),
    completed_tasks: Number(row.completed_tasks || 0),
    progress_percent: Number(row.progress_percent || 0),
  };
}

function normalizeDeadlineRow(row) {
  return {
    id: row.id,
    project_id: row.project_id,
    project_title: row.project_title,
    mini_project_id: row.mini_project_id,
    mini_project_title: row.mini_project_title,
    title: row.title,
    status: row.status,
    priority: row.priority,
    deadline: row.deadline,
    is_overdue: Boolean(row.is_overdue),
  };
}

async function getDashboardSummary(userId) {
  const [
    [projectCountRows],
    [taskCountRows],
    [unreadNotifRows],
    [pendingCountRows],
    [activeProjectRows],
    [upcomingDeadlineRows],
    [pendingValidationRows],
  ] = await Promise.all([
    // 1. Project counts
    pool.execute(
      `SELECT
         COUNT(*) AS total_projects,
         COUNT(CASE WHEN p.status = 'ACTIVE' THEN 1 END) AS active_projects_count
       FROM projects p
       INNER JOIN project_members pm ON pm.project_id = p.id
       WHERE pm.user_id = ?`,
      [userId]
    ),

    // 2. Assigned task counts across projects the user currently belongs to
    pool.execute(
      `SELECT
         COUNT(t.id) AS assigned_tasks_total,
         COUNT(CASE WHEN t.status = 'TODO' THEN 1 END) AS assigned_tasks_todo,
         COUNT(CASE WHEN t.status = 'IN_PROGRESS' THEN 1 END) AS assigned_tasks_in_progress,
         COUNT(CASE WHEN t.status = 'SUBMITTED' THEN 1 END) AS assigned_tasks_submitted,
         COUNT(CASE WHEN t.status = 'COMPLETED' THEN 1 END) AS assigned_tasks_completed
       FROM tasks t
       INNER JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
       WHERE t.assignee_id = ?`,
      [userId, userId]
    ),

    // 3. Unread notifications badge count
    pool.execute(
      `SELECT COUNT(*) AS unread_notifications_count
       FROM notifications
       WHERE user_id = ? AND is_read = FALSE`,
      [userId]
    ),

    // 4. Total pending validations waiting on this user (LEADER projects only)
    pool.execute(
      `SELECT COUNT(s.id) AS pending_validations_count
       FROM submissions s
       INNER JOIN tasks t ON t.id = s.task_id
       INNER JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
       WHERE pm.role = 'LEADER' AND s.status = 'PENDING'`,
      [userId]
    ),

    // 5. Active projects with dynamic progress_percent
    pool.execute(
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
       WHERE p.status = 'ACTIVE'
       GROUP BY p.id, pm.role
       ORDER BY (p.deadline IS NULL) ASC, p.deadline ASC, p.created_at DESC`,
      [userId]
    ),

    // 6. Upcoming (or overdue) non-completed tasks assigned to this user
    pool.execute(
      `SELECT
         t.id,
         t.project_id,
         p.title AS project_title,
         t.mini_project_id,
         mp.title AS mini_project_title,
         t.title,
         t.status,
         t.priority,
         t.deadline,
         (t.deadline < UTC_TIMESTAMP()) AS is_overdue
       FROM tasks t
       INNER JOIN projects p ON p.id = t.project_id
       INNER JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
       LEFT JOIN mini_projects mp ON mp.id = t.mini_project_id
       WHERE t.assignee_id = ?
         AND p.status = 'ACTIVE'
         AND t.status <> 'COMPLETED'
       ORDER BY t.deadline ASC, t.id ASC
       LIMIT 10`,
      [userId, userId]
    ),

    // 7. Pending submissions awaiting review in projects where this user is LEADER
    pool.execute(
      `SELECT
         s.id,
         s.task_id,
         t.title AS task_title,
         t.deadline AS task_deadline,
         t.project_id,
         p.title AS project_title,
         s.submitted_by,
         u.full_name AS submitted_by_name,
         s.comment,
         s.link_url,
         s.file_path,
         s.status,
         s.created_at
       FROM submissions s
       INNER JOIN tasks t ON t.id = s.task_id
       INNER JOIN projects p ON p.id = t.project_id
       INNER JOIN project_members pm ON pm.project_id = t.project_id AND pm.user_id = ?
       INNER JOIN users u ON u.id = s.submitted_by
       WHERE pm.role = 'LEADER'
         AND s.status = 'PENDING'
       ORDER BY s.created_at ASC, s.id ASC
       LIMIT 20`,
      [userId]
    ),
  ]);

  const projectCounts = projectCountRows[0] || {};
  const taskCounts = taskCountRows[0] || {};
  const unreadNotif = unreadNotifRows[0] || {};
  const pendingCount = pendingCountRows[0] || {};

  return {
    metrics: {
      total_projects: Number(projectCounts.total_projects || 0),
      active_projects_count: Number(projectCounts.active_projects_count || 0),
      assigned_tasks_total: Number(taskCounts.assigned_tasks_total || 0),
      assigned_tasks_todo: Number(taskCounts.assigned_tasks_todo || 0),
      assigned_tasks_in_progress: Number(taskCounts.assigned_tasks_in_progress || 0),
      assigned_tasks_submitted: Number(taskCounts.assigned_tasks_submitted || 0),
      assigned_tasks_completed: Number(taskCounts.assigned_tasks_completed || 0),
      pending_validations_count: Number(pendingCount.pending_validations_count || 0),
      unread_notifications_count: Number(unreadNotif.unread_notifications_count || 0),
    },
    active_projects: activeProjectRows.map(normalizeActiveProjectRow),
    upcoming_deadlines: upcomingDeadlineRows.map(normalizeDeadlineRow),
    pending_validations: pendingValidationRows,
  };
}

module.exports = {
  getDashboardSummary,
};
