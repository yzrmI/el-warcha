const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('./auditService');
const { resolveClientBaseUrl } = require('../utils/tokenGenerator');
const { sendPasswordResetEmail } = require('./emailService');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

async function getUserById(userId) {
  const [rows] = await pool.execute(
    `SELECT id, full_name, email, avatar_url, preferred_language, created_at
     FROM users
     WHERE id = ?`,
    [userId]
  );
  return rows[0] || null;
}

async function registerUser({ full_name, email, password, preferred_language = 'fr' }) {
  const normalizedEmail = email.trim().toLowerCase();

  const [existing] = await pool.execute(
    'SELECT id FROM users WHERE email = ?',
    [normalizedEmail]
  );

  if (existing.length > 0) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_ALREADY_EXISTS');
  }

  const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

  const [result] = await pool.execute(
    `INSERT INTO users (full_name, email, password_hash, preferred_language, gdpr_consent_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [full_name.trim(), normalizedEmail, password_hash, preferred_language]
  );

  const user = await getUserById(result.insertId);
  const token = signToken(user);

  return { token, user };
}

async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();

  const [rows] = await pool.execute(
    `SELECT id, full_name, email, password_hash, avatar_url, preferred_language, created_at
     FROM users
     WHERE email = ?`,
    [normalizedEmail]
  );

  if (rows.length === 0) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const record = rows[0];
  const isPasswordValid = await bcrypt.compare(password, record.password_hash);

  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const user = {
    id: record.id,
    full_name: record.full_name,
    email: record.email,
    avatar_url: record.avatar_url,
    preferred_language: record.preferred_language,
    created_at: record.created_at,
  };

  const token = signToken(user);
  return { token, user };
}

async function updateUserProfile(userId, updates) {
  const allowedFields = ['full_name', 'avatar_url', 'preferred_language'];
  const setClauses = [];
  const values = [];

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      setClauses.push(`${field} = ?`);
      values.push(typeof updates[field] === 'string' ? updates[field].trim() : updates[field]);
    }
  }

  if (setClauses.length === 0) {
    throw new AppError('Provide at least one field to update', 400, 'EMPTY_UPDATE');
  }

  values.push(userId);

  await pool.execute(
    `UPDATE users SET ${setClauses.join(', ')} WHERE id = ?`,
    values
  );

  return getUserById(userId);
}

async function deleteUserAccount(userId, ipAddress) {
  try {
    const [result] = await pool.execute('DELETE FROM users WHERE id = ?', [userId]);

    if (result.affectedRows === 0) {
      throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
    }
  } catch (err) {
    // schema.sql uses ON DELETE RESTRICT on projects, mini_projects, tasks, and submissions
    if (err.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new AppError(
        'Cannot delete account while you still own or are assigned to existing projects, tasks, or submissions',
        409,
        'ACCOUNT_HAS_LINKED_RECORDS'
      );
    }
    throw err;
  }

  await logAudit({
    user_id: null,
    action: 'USER_DELETE',
    entity_type: 'USER',
    entity_id: userId,
    details: { reason: 'gdpr_self_erasure' },
    ip_address: ipAddress,
  });
}

function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

async function requestPasswordReset(email, requestOrigin = '') {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return;

  const [users] = await pool.execute(
    'SELECT id, email, full_name FROM users WHERE LOWER(email) = ? LIMIT 1',
    [normalizedEmail]
  );

  // Always return cleanly to avoid leaking whether an email exists
  if (users.length === 0) return;

  const user = users[0];
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);

  await pool.execute(
    'DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL',
    [user.id]
  );
  await pool.execute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 HOUR))`,
    [user.id, tokenHash]
  );

  const baseUrl = resolveClientBaseUrl(requestOrigin);
  const resetUrl = `${baseUrl}/reset-password?token=${rawToken}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      name: user.full_name,
      resetUrl,
    });
  } catch (err) {
    console.error('[authService] Failed to send password reset email:', err.message);
  }
}

async function resetPassword(rawToken, newPassword, ipAddress = null) {
  if (!rawToken || !newPassword || newPassword.length < 8) {
    throw new AppError(
      'Invalid token or password must be at least 8 characters.',
      400,
      'INVALID_RESET_TOKEN'
    );
  }

  const tokenHash = hashResetToken(rawToken);
  const [rows] = await pool.execute(
    `SELECT id, user_id
     FROM password_reset_tokens
     WHERE token_hash = ?
       AND used_at IS NULL
       AND expires_at > UTC_TIMESTAMP()
     LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) {
    throw new AppError(
      'Reset link is invalid or has expired.',
      400,
      'INVALID_RESET_TOKEN'
    );
  }

  const password_hash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('UPDATE users SET password_hash = ? WHERE id = ?', [
      password_hash,
      rows[0].user_id,
    ]);
    await connection.execute(
      'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?',
      [rows[0].id]
    );
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }

  await logAudit({
    user_id: rows[0].user_id,
    action: 'USER_PASSWORD_RESET',
    entity_type: 'USER',
    entity_id: rows[0].user_id,
    ip_address: ipAddress,
  });
}

module.exports = {
  registerUser,
  loginUser,
  updateUserProfile,
  deleteUserAccount,
  requestPasswordReset,
  resetPassword,
};
