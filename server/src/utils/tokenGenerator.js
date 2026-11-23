const crypto = require('crypto');
const env = require('../config/env');

/**
 * Generates a cryptographically secure, URL-safe hexadecimal token.
 * Default: 32 random bytes = 64 hex characters (fits VARCHAR(128) in invitations.token).
 */
function generateInviteToken(byteLength = 32) {
  if (!Number.isInteger(byteLength) || byteLength < 16 || byteLength > 64) {
    throw new Error('byteLength must be an integer between 16 and 64');
  }

  return crypto.randomBytes(byteLength).toString('hex');
}

/**
 * Builds the full frontend invitation URL using CLIENT_URL from config/env.js.
 */
function buildInviteUrl(token) {
  const baseUrl = env.clientUrl.replace(/\/+$/, '');
  return `${baseUrl}/invite/${token}`;
}

module.exports = {
  generateInviteToken,
  buildInviteUrl,
};
