const { pool } = require('../config/db');
const realtimeService = require('../services/realtimeService');

const VALID_NOTIFICATION_TYPES = [
  'INVITATION',
  'TASK_ASSIGNED',
  'SUBMISSION_CREATED',
  'SUBMISSION_ACCEPTED',
  'SUBMISSION_REJECTED',
];

/**
 * Inserts a single notification into the `notifications` table.
 * Accepts an optional `dbClient` (e.g., an active MySQL transaction connection).
 */
async function createNotification(
  { user_id, type, title, message, reference_id = null },
  dbClient = pool
) {
  if (!VALID_NOTIFICATION_TYPES.includes(type)) {
    throw new Error(`Invalid notification type: ${type}`);
  }

  const safeTitle = String(title).trim().slice(0, 150);
  const safeMessage = String(message).trim();

  const [result] = await dbClient.execute(
    `INSERT INTO notifications (user_id, type, title, message, reference_id)
     VALUES (?, ?, ?, ?, ?)`,
    [user_id, type, safeTitle, safeMessage, reference_id]
  );

  const payload = {
    id: result.insertId,
    user_id,
    type,
    title: safeTitle,
    message: safeMessage,
    reference_id,
    is_read: false,
    created_at: new Date().toISOString(),
  };

  if (dbClient === pool) {
    realtimeService.sendToUser(user_id, 'notification', payload);
  } else {
    // Allow enclosing transaction to commit before client acts on the SSE event
    setTimeout(() => {
      realtimeService.sendToUser(user_id, 'notification', payload);
    }, 80);
  }

  return result.insertId;
}

/**
 * Sends the same notification to every LEADER of a project (optionally excluding one user,
 * e.g., if a Leader submits work on their own assigned task).
 */
async function notifyProjectLeaders(
  projectId,
  { type, title, message, reference_id = null, excludeUserId = null },
  dbClient = pool
) {
  const [leaders] = await dbClient.execute(
    `SELECT user_id
     FROM project_members
     WHERE project_id = ? AND role = 'LEADER'`,
    [projectId]
  );

  const recipients = leaders
    .map((row) => row.user_id)
    .filter((leaderId) => excludeUserId === null || Number(leaderId) !== Number(excludeUserId));

  for (const leaderId of recipients) {
    await createNotification(
      {
        user_id: leaderId,
        type,
        title,
        message,
        reference_id,
      },
      dbClient
    );
  }

  return recipients.length;
}

module.exports = {
  VALID_NOTIFICATION_TYPES,
  createNotification,
  notifyProjectLeaders,
};
