const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { logAudit } = require('./auditService');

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

module.exports = {
  registerUser,
  loginUser,
  updateUserProfile,
  deleteUserAccount,
};
