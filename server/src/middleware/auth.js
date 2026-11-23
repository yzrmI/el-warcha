const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { pool } = require('../config/db');
const { AppError } = require('./errorHandler');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication token is required', 401, 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch (err) {
      throw new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN');
    }

    const [rows] = await pool.execute(
      `SELECT id, full_name, email, avatar_url, preferred_language, created_at
       FROM users
       WHERE id = ?`,
      [payload.sub]
    );

    if (rows.length === 0) {
      throw new AppError('User account no longer exists', 401, 'USER_NOT_FOUND');
    }

    req.user = rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticate };
