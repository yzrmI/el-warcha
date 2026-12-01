const crypto = require('crypto');
const env = require('../config/env');

const DEFAULT_PUBLIC_CLIENT_URL = 'https://el-warcha.vercel.app';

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
 * Resolves a safe frontend base URL for invitation links, avoiding wildcards (*)
 * or comma-separated CORS lists in CLIENT_URL.
 */
function resolveClientBaseUrl(requestOrigin = '') {
  const configuredList = String(env.clientUrl || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s && s !== '*');

  if (requestOrigin) {
    try {
      const parsed = new URL(requestOrigin);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        const cleanOrigin = parsed.origin.replace(/\/+$/, '');
        if (
          env.clientUrl === '*' ||
          configuredList.includes(cleanOrigin) ||
          parsed.hostname === 'localhost' ||
          parsed.hostname === '127.0.0.1' ||
          parsed.hostname.endsWith('.vercel.app')
        ) {
          return cleanOrigin;
        }
      }
    } catch {
      // Ignore malformed Origin header
    }
  }

  if (configuredList.length > 0) {
    return configuredList[0];
  }

  return DEFAULT_PUBLIC_CLIENT_URL;
}

/**
 * Builds the full frontend invitation URL.
 */
function buildInviteUrl(token, requestOrigin = '') {
  const baseUrl = resolveClientBaseUrl(requestOrigin);
  return `${baseUrl}/invite/${token}`;
}

module.exports = {
  generateInviteToken,
  resolveClientBaseUrl,
  buildInviteUrl,
};
