const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');

function normalizeNotificationRow(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    type: row.type,
    title: row.title,
    message: row.message,
    reference_id: row.reference_id,
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
  };
}

async function listUserNotifications(userId, { unread_only = false } = {}) {
  const conditions = ['user_id = ?'];
  const params = [userId];

  if (unread_only) {
    conditions.push('is_read = FALSE');
  }

  const [rows] = await pool.execute(
    `SELECT
       id,
       user_id,
       type,
       title,
       message,
       reference_id,
       is_read,
       created_at
     FROM notifications
     WHERE ${conditions.join(' AND ')}
     ORDER BY created_at DESC, id DESC`,
    params
  );

  return rows.map(normalizeNotificationRow);
}

async function markNotificationAsRead(notificationId, userId) {
  const [rows] = await pool.execute(
    `SELECT
       id,
       user_id,
       type,
       title,
       message,
       reference_id,
       is_read,
       created_at
     FROM notifications
     WHERE id = ? AND user_id = ?`,
    [notificationId, userId]
  );

  if (rows.length === 0) {
    throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
  }

  if (!rows[0].is_read) {
    await pool.execute(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = ? AND user_id = ?`,
      [notificationId, userId]
    );
  }

  return normalizeNotificationRow({
    ...rows[0],
    is_read: true,
  });
}

module.exports = {
  listUserNotifications,
  markNotificationAsRead,
};
