const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { generateInviteToken, buildInviteUrl } = require('../utils/tokenGenerator');
const { addDaysToNowMysql } = require('../utils/dateUtils');
const { createNotification } = require('../utils/notificationHelper');
const { sendInvitationEmail } = require('./emailService');

function formatInvitationRow(row, clientOrigin = '') {
  return {
    id: row.id,
    project_id: row.project_id,
    invited_by: row.invited_by,
    inviter_name: row.inviter_name,
    email: row.email,
    token: row.token,
    invite_url: buildInviteUrl(row.token, clientOrigin),
    role: row.role,
    status: row.status,
    expires_at: row.expires_at,
    created_at: row.created_at,
  };
}

async function expireStaleProjectInvitations(projectId) {
  await pool.execute(
    `UPDATE invitations
     SET status = 'EXPIRED'
     WHERE project_id = ?
       AND status = 'PENDING'
       AND expires_at <= UTC_TIMESTAMP()`,
    [projectId]
  );
}

async function listProjectInvitations(projectId, clientOrigin = '') {
  await expireStaleProjectInvitations(projectId);

  const [rows] = await pool.execute(
    `SELECT
       i.id,
       i.project_id,
       i.invited_by,
       u.full_name AS inviter_name,
       i.email,
       i.token,
       i.role,
       i.status,
       i.expires_at,
       i.created_at
     FROM invitations i
     INNER JOIN users u ON u.id = i.invited_by
     WHERE i.project_id = ?
     ORDER BY i.created_at DESC`,
    [projectId]
  );

  return rows.map((row) => formatInvitationRow(row, clientOrigin));
}

async function createInvitation(
  projectId,
  inviterUserId,
  { email = null, role = 'MEMBER', expires_in_days = 7 },
  clientOrigin = ''
) {
  await expireStaleProjectInvitations(projectId);

  const normalizedEmail = email ? email.trim().toLowerCase() : null;

  if (normalizedEmail) {
    // Prevent inviting a user who is already a member of this project
    const [existingMember] = await pool.execute(
      `SELECT pm.id
       FROM project_members pm
       INNER JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = ? AND LOWER(u.email) = ?`,
      [projectId, normalizedEmail]
    );

    if (existingMember.length > 0) {
      throw new AppError(
        'A user with this email is already a member of the project',
        409,
        'ALREADY_PROJECT_MEMBER'
      );
    }

    // Prevent duplicate active pending invitations to the same email
    const [existingInvite] = await pool.execute(
      `SELECT id
       FROM invitations
       WHERE project_id = ?
         AND LOWER(email) = ?
         AND status = 'PENDING'
         AND expires_at > UTC_TIMESTAMP()`,
      [projectId, normalizedEmail]
    );

    if (existingInvite.length > 0) {
      throw new AppError(
        'An active pending invitation already exists for this email',
        409,
        'INVITATION_ALREADY_EXISTS'
      );
    }
  }

  const token = generateInviteToken();
  const expiresAt = addDaysToNowMysql(expires_in_days);

  const [result] = await pool.execute(
    `INSERT INTO invitations (project_id, invited_by, email, token, role, status, expires_at)
     VALUES (?, ?, ?, ?, ?, 'PENDING', ?)`,
    [projectId, inviterUserId, normalizedEmail, token, role, expiresAt]
  );

  if (normalizedEmail) {
    const [metaRows] = await pool.execute(
      `SELECT p.title AS project_title, u.full_name AS inviter_name
       FROM projects p
       INNER JOIN users u ON u.id = ?
       WHERE p.id = ?`,
      [inviterUserId, projectId]
    );

    const projectTitle = metaRows[0]?.project_title || 'a project';
    const inviterName = metaRows[0]?.inviter_name || 'A project leader';

    const [targetUsers] = await pool.execute(
      `SELECT id FROM users WHERE LOWER(email) = ?`,
      [normalizedEmail]
    );

    if (targetUsers.length > 0) {
      await createNotification({
        user_id: targetUsers[0].id,
        type: 'INVITATION',
        title: `Project invitation: "${projectTitle}"`,
        message: `${inviterName} invited you to join "${projectTitle}" as ${role}.`,
        reference_id: result.insertId,
      });
    }

    try {
      await sendInvitationEmail({
        to: normalizedEmail,
        inviterName,
        projectName: projectTitle,
        inviteUrl: buildInviteUrl(token, clientOrigin),
      });
    } catch (err) {
      console.warn('[invitationService] Failed to send invitation email:', err.message);
    }
  }

  const [rows] = await pool.execute(
    `SELECT
       i.id,
       i.project_id,
       i.invited_by,
       u.full_name AS inviter_name,
       i.email,
       i.token,
       i.role,
       i.status,
       i.expires_at,
       i.created_at
     FROM invitations i
     INNER JOIN users u ON u.id = i.invited_by
     WHERE i.id = ?`,
    [result.insertId]
  );

  return formatInvitationRow(rows[0], clientOrigin);
}

async function getInvitationByToken(token) {
  const [rows] = await pool.execute(
    `SELECT
       i.id,
       i.project_id,
       p.title AS project_title,
       p.description AS project_description,
       i.invited_by,
       u.full_name AS inviter_name,
       i.email,
       i.token,
       i.role,
       i.status,
       i.expires_at,
       i.created_at,
       (i.expires_at <= UTC_TIMESTAMP()) AS is_expired
     FROM invitations i
     INNER JOIN projects p ON p.id = i.project_id
     INNER JOIN users u ON u.id = i.invited_by
     WHERE i.token = ?`,
    [token]
  );

  if (rows.length === 0) {
    throw new AppError('Invitation not found', 404, 'INVITATION_NOT_FOUND');
  }

  const invite = rows[0];
  let effectiveStatus = invite.status;

  if (invite.status === 'PENDING' && Boolean(invite.is_expired)) {
    await pool.execute(
      `UPDATE invitations SET status = 'EXPIRED' WHERE id = ? AND status = 'PENDING'`,
      [invite.id]
    );
    effectiveStatus = 'EXPIRED';
  }

  return {
    id: invite.id,
    project_id: invite.project_id,
    project_title: invite.project_title,
    project_description: invite.project_description,
    inviter_name: invite.inviter_name,
    role: invite.role,
    status: effectiveStatus,
    is_shareable_link: invite.email === null,
    expires_at: invite.expires_at,
    created_at: invite.created_at,
  };
}

async function acceptInvitation(token, currentUser) {
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      `SELECT
         i.id,
         i.project_id,
         p.title AS project_title,
         i.email,
         i.role,
         i.status,
         i.expires_at,
         (i.expires_at <= UTC_TIMESTAMP()) AS is_expired
       FROM invitations i
       INNER JOIN projects p ON p.id = i.project_id
       WHERE i.token = ?
       FOR UPDATE`,
      [token]
    );

    if (rows.length === 0) {
      throw new AppError('Invitation not found', 404, 'INVITATION_NOT_FOUND');
    }

    const invite = rows[0];

    if (invite.status === 'PENDING' && Boolean(invite.is_expired)) {
      await connection.execute(
        `UPDATE invitations SET status = 'EXPIRED' WHERE id = ?`,
        [invite.id]
      );
      await connection.commit();
      throw new AppError('This invitation has expired', 400, 'INVITATION_EXPIRED');
    }

    if (invite.status !== 'PENDING') {
      throw new AppError(
        `This invitation is no longer valid (status: ${invite.status})`,
        400,
        'INVITATION_NOT_PENDING'
      );
    }

    // Email-targeted invitations must match the authenticated user's email
    if (invite.email !== null) {
      if (currentUser.email.trim().toLowerCase() !== invite.email.trim().toLowerCase()) {
        throw new AppError(
          'This invitation was sent to a different email address',
          403,
          'INVITATION_EMAIL_MISMATCH'
        );
      }
    }

    // Check if the user is already in this project
    const [existingMember] = await connection.execute(
      `SELECT id
       FROM project_members
       WHERE project_id = ? AND user_id = ?`,
      [invite.project_id, currentUser.id]
    );

    if (existingMember.length > 0) {
      throw new AppError(
        'You are already a member of this project',
        409,
        'ALREADY_PROJECT_MEMBER'
      );
    }

    // Add user to project_members with the invited role
    await connection.execute(
      `INSERT INTO project_members (project_id, user_id, role)
       VALUES (?, ?, ?)`,
      [invite.project_id, currentUser.id, invite.role]
    );

    // Email invitations are single-use (mark ACCEPTED); shareable links (email IS NULL) remain PENDING until expiry
    let updatedStatus = invite.status;
    if (invite.email !== null) {
      await connection.execute(
        `UPDATE invitations SET status = 'ACCEPTED' WHERE id = ?`,
        [invite.id]
      );
      updatedStatus = 'ACCEPTED';
    }

    await connection.commit();

    return {
      message: 'Invitation accepted successfully',
      project_id: invite.project_id,
      project_title: invite.project_title,
      user_id: currentUser.id,
      role: invite.role,
      invitation_status: updatedStatus,
    };
  } catch (err) {
    // Only roll back if the transaction is still open (expired invitations already committed)
    if (err.code !== 'INVITATION_EXPIRED') {
      await connection.rollback();
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function declineInvitation(token, currentUser) {
  const [rows] = await pool.execute(
    `SELECT
       id,
       project_id,
       email,
       status,
       expires_at,
       (expires_at <= UTC_TIMESTAMP()) AS is_expired
     FROM invitations
     WHERE token = ?`,
    [token]
  );

  if (rows.length === 0) {
    throw new AppError('Invitation not found', 404, 'INVITATION_NOT_FOUND');
  }

  const invite = rows[0];

  if (invite.email === null) {
    throw new AppError(
      'Shareable invite links cannot be declined; only email invitations can be declined',
      400,
      'CANNOT_DECLINE_SHAREABLE_LINK'
    );
  }

  if (currentUser.email.trim().toLowerCase() !== invite.email.trim().toLowerCase()) {
    throw new AppError(
      'This invitation was sent to a different email address',
      403,
      'INVITATION_EMAIL_MISMATCH'
    );
  }

  if (invite.status === 'PENDING' && Boolean(invite.is_expired)) {
    await pool.execute(
      `UPDATE invitations SET status = 'EXPIRED' WHERE id = ? AND status = 'PENDING'`,
      [invite.id]
    );
    throw new AppError('This invitation has expired', 400, 'INVITATION_EXPIRED');
  }

  if (invite.status !== 'PENDING') {
    throw new AppError(
      `This invitation cannot be declined (status: ${invite.status})`,
      400,
      'INVITATION_NOT_PENDING'
    );
  }

  await pool.execute(
    `UPDATE invitations SET status = 'DECLINED' WHERE id = ?`,
    [invite.id]
  );

  return {
    id: invite.id,
    project_id: invite.project_id,
    status: 'DECLINED',
    message: 'Invitation declined',
  };
}

module.exports = {
  listProjectInvitations,
  createInvitation,
  getInvitationByToken,
  acceptInvitation,
  declineInvitation,
};
