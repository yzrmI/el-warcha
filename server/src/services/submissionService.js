const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');
const { uploadRoot } = require('../config/upload');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('./auditService');
const { createNotification, notifyProjectLeaders } = require('../utils/notificationHelper');
const realtimeService = require('./realtimeService');

const SUBMISSION_SELECT = `
  SELECT
    s.id,
    s.task_id,
    s.submitted_by,
    submitter.full_name AS submitted_by_name,
    submitter.email AS submitted_by_email,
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
`;

async function getSubmissionById(submissionId) {
  const [rows] = await pool.execute(
    `${SUBMISSION_SELECT}
     WHERE s.id = ?`,
    [submissionId]
  );

  if (rows.length === 0) {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  return rows[0];
}

async function listTaskSubmissions(taskId) {
  const [rows] = await pool.execute(
    `${SUBMISSION_SELECT}
     WHERE s.task_id = ?
     ORDER BY s.created_at ASC, s.id ASC`,
    [taskId]
  );

  return rows;
}

async function createSubmission(
  taskId,
  submitterUser,
  { comment = null, link_url = null, file_path = null }
) {
  const connection = await pool.getConnection();
  let submissionId;

  try {
    await connection.beginTransaction();

    // Lock the task row to prevent concurrent duplicate submissions
    const [taskRows] = await connection.execute(
      `SELECT id, project_id, title, assignee_id, status
       FROM tasks
       WHERE id = ?
       FOR UPDATE`,
      [taskId]
    );

    if (taskRows.length === 0) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    const task = taskRows[0];

    if (task.status === 'SUBMITTED') {
      throw new AppError(
        'This task already has a pending submission awaiting review',
        409,
        'TASK_ALREADY_SUBMITTED'
      );
    }

    if (task.status === 'COMPLETED') {
      throw new AppError(
        'Cannot submit work for a task that is already completed',
        409,
        'TASK_ALREADY_COMPLETED'
      );
    }

    const [insertResult] = await connection.execute(
      `INSERT INTO submissions (task_id, submitted_by, comment, link_url, file_path, status)
       VALUES (?, ?, ?, ?, ?, 'PENDING')`,
      [taskId, submitterUser.id, comment, link_url, file_path]
    );

    submissionId = insertResult.insertId;

    await connection.execute(
      `UPDATE tasks
       SET status = 'SUBMITTED'
       WHERE id = ?`,
      [taskId]
    );

    await notifyProjectLeaders(
      task.project_id,
      {
        type: 'SUBMISSION_CREATED',
        title: `New submission for "${task.title}"`,
        message: `${submitterUser.full_name} submitted work for task "${task.title}".`,
        reference_id: task.id,
        excludeUserId: submitterUser.id,
      },
      connection
    );

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  const submission = await getSubmissionById(submissionId);
  realtimeService.broadcastToProject(task.project_id, 'workspace:update', {
    entity: 'submission',
    action: 'created',
    taskId,
  });
  return {
    ...submission,
    task_status: 'SUBMITTED',
  };
}

async function reviewSubmission(
  submissionId,
  reviewerUser,
  { decision, review_comment = null },
  ipAddress
) {
  const normalizedComment =
    review_comment && review_comment.trim() !== '' ? review_comment.trim() : null;

  if (decision === 'REJECTED' && !normalizedComment) {
    throw new AppError(
      'A review_comment is required when rejecting a submission',
      400,
      'REVIEW_COMMENT_REQUIRED'
    );
  }

  const nextTaskStatus = decision === 'ACCEPTED' ? 'COMPLETED' : 'IN_PROGRESS';
  const connection = await pool.getConnection();
  let taskContext;

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT
         s.id,
         s.task_id,
         s.submitted_by,
         s.status,
         t.project_id,
         t.title AS task_title
       FROM submissions s
       INNER JOIN tasks t ON t.id = s.task_id
       WHERE s.id = ?
       FOR UPDATE`,
      [submissionId]
    );

    if (rows.length === 0) {
      throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
    }

    const submission = rows[0];

    if (submission.status !== 'PENDING') {
      throw new AppError(
        `This submission has already been reviewed (status: ${submission.status})`,
        409,
        'SUBMISSION_ALREADY_REVIEWED'
      );
    }

    await connection.execute(
      `UPDATE submissions
       SET status = ?,
           reviewed_by = ?,
           review_comment = ?,
           reviewed_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [decision, reviewerUser.id, normalizedComment, submissionId]
    );

    await connection.execute(
      `UPDATE tasks
       SET status = ?
       WHERE id = ?`,
      [nextTaskStatus, submission.task_id]
    );

    const isAccepted = decision === 'ACCEPTED';
    await createNotification(
      {
        user_id: submission.submitted_by,
        type: isAccepted ? 'SUBMISSION_ACCEPTED' : 'SUBMISSION_REJECTED',
        title: isAccepted
          ? `Submission accepted: "${submission.task_title}"`
          : `Submission rejected: "${submission.task_title}"`,
        message: isAccepted
          ? `${reviewerUser.full_name} accepted your submission for "${submission.task_title}".`
          : `${reviewerUser.full_name} requested changes on "${submission.task_title}": ${normalizedComment}`,
        reference_id: submission.task_id,
      },
      connection
    );

    taskContext = {
      task_id: submission.task_id,
      project_id: submission.project_id,
    };

    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    user_id: reviewerUser.id,
    action: 'SUBMISSION_REVIEW',
    entity_type: 'SUBMISSION',
    entity_id: submissionId,
    details: {
      task_id: taskContext.task_id,
      project_id: taskContext.project_id,
      decision,
      review_comment: normalizedComment,
    },
    ip_address: ipAddress,
  });

  const updatedSubmission = await getSubmissionById(submissionId);
  realtimeService.broadcastToProject(taskContext.project_id, 'workspace:update', {
    entity: 'submission',
    action: 'reviewed',
    taskId: taskContext.task_id,
  });
  return {
    ...updatedSubmission,
    task_status: nextTaskStatus,
  };
}

async function getSubmissionFileInfo(submissionId) {
  const [rows] = await pool.execute(
    `SELECT id, file_path
     FROM submissions
     WHERE id = ?`,
    [submissionId]
  );

  if (rows.length === 0) {
    throw new AppError('Submission not found', 404, 'SUBMISSION_NOT_FOUND');
  }

  const storedPath = rows[0].file_path;
  if (!storedPath) {
    throw new AppError('This submission does not contain an uploaded file', 404, 'FILE_NOT_FOUND');
  }

  // Use path.basename to strictly prevent any directory traversal outside uploadRoot
  const safeFilename = path.basename(storedPath);
  const absolutePath = path.join(uploadRoot, safeFilename);

  if (!fs.existsSync(absolutePath)) {
    throw new AppError('Uploaded file could not be found on server storage', 404, 'FILE_MISSING');
  }

  return {
    absolutePath,
    filename: safeFilename,
  };
}

module.exports = {
  listTaskSubmissions,
  createSubmission,
  reviewSubmission,
  getSubmissionFileInfo,
};
