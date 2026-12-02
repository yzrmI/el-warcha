const crypto = require('crypto');
const cron = require('node-cron');
const { pool } = require('../config/db');
const env = require('../config/env');

const RPM_COOLDOWN_SECONDS = 65;
const TRANSIENT_COOLDOWN_SECONDS = 15;
const FALLBACK_GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3-flash-preview'];

let poolTableReady = false;
let schedulerStarted = false;
let activeVerificationPromise = null;

function hashKey(key) {
  return crypto.createHash('sha256').update(key).digest('hex');
}

function maskKey(key) {
  if (!key || key.length < 12) return '***';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function getPacificDateString(date = new Date()) {
  const normalized =
    typeof date === 'string' && !date.includes('T')
      ? new Date(`${date.replace(' ', 'T')}Z`)
      : new Date(date);

  if (Number.isNaN(normalized.getTime())) return null;

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(normalized);
}

function getConfiguredGeminiKeys() {
  const raw = env.ai.geminiApiKeys || env.ai.apiKey || '';
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

function isPoolEnabled() {
  return poolTableReady && getConfiguredGeminiKeys().length > 0;
}

/**
 * Sync comma-separated GEMINI_API_KEYS (or AI_API_KEY) into MySQL on startup.
 */
async function syncKeysFromEnv() {
  const keys = getConfiguredGeminiKeys();

  try {
    for (let i = 0; i < keys.length; i += 1) {
      const apiKey = keys[i];
      const keyHash = hashKey(apiKey);
      const label = `key-${String(i + 1).padStart(2, '0')}`;

      await pool.query(
        `INSERT IGNORE INTO ai_api_keys (label, api_key, key_hash, status)
         VALUES (?, ?, ?, 'active')`,
        [label, apiKey, keyHash]
      );
    }
    poolTableReady = true;
    if (keys.length > 0) {
      console.log(`[aiKeyManager] Synced ${keys.length} Gemini key(s) into ai_api_keys.`);
    }
  } catch (err) {
    if (err.code === 'ER_NO_SUCH_TABLE') {
      poolTableReady = false;
      console.warn(
        '[aiKeyManager] Table "ai_api_keys" not found; using single AI_API_KEY fallback until schema is migrated.'
      );
      return;
    }
    throw err;
  }
}

async function selectFirstActiveKey(excludeIds = []) {
  await pool.query(
    `UPDATE ai_api_keys
     SET status = 'active', cooldown_until = NULL
     WHERE status = 'cooldown' AND cooldown_until <= NOW()`
  );

  let sql = `
    SELECT id, label, api_key, status
    FROM ai_api_keys
    WHERE status = 'active'
  `;
  const params = [];

  if (excludeIds.length > 0) {
    sql += ` AND id NOT IN (${excludeIds.map(() => '?').join(',')})`;
    params.push(...excludeIds);
  }

  sql += ' ORDER BY id ASC LIMIT 1';

  const [rows] = await pool.query(sql, params);
  return rows[0] || null;
}

/**
 * Return the first usable key in priority order.
 * Includes a lazy Pacific-Time daily reset fallback for free hosts that sleep past 00:05 PT.
 */
async function getWorkingKey(excludeIds = []) {
  const activeKey = await selectFirstActiveKey(excludeIds);
  if (activeKey) return activeKey;

  // Lazy fallback: only run on initial attempt when no keys are excluded
  if (excludeIds.length === 0) {
    const [rows] = await pool.query(
      `SELECT MAX(last_checked_at) AS last_checked_at
       FROM ai_api_keys
       WHERE status != 'invalid'`
    );
    const lastCheckedAt = rows[0]?.last_checked_at || null;
    const todayPT = getPacificDateString(new Date());
    const lastCheckedPT = lastCheckedAt ? getPacificDateString(lastCheckedAt) : null;

    if (!lastCheckedPT || (todayPT && lastCheckedPT < todayPT)) {
      await verifyAndResetKeys({ includeInvalid: false });
      return selectFirstActiveKey(excludeIds);
    }
  }

  return null;
}

async function recordSuccess(keyId) {
  await pool.query(
    `UPDATE ai_api_keys
     SET status = 'active',
         daily_requests = daily_requests + 1,
         consecutive_429 = 0,
         cooldown_until = NULL,
         last_used_at = NOW(),
         last_error = NULL
     WHERE id = ?`,
    [keyId]
  );
}

/**
 * Classify Gemini API error responses into invalid, exhausted, cooldown, or transient.
 */
function getCandidateModels(primaryModel = env.ai.model) {
  const normalized = (primaryModel || '').trim();
  return [...new Set([normalized, ...FALLBACK_GEMINI_MODELS].filter(Boolean))];
}

function isModelNotFoundError(status, bodyText = '') {
  const text = String(bodyText || '').toLowerCase();
  return (
    status === 404 ||
    text.includes('not_found') ||
    text.includes('no longer available') ||
    (text.includes('models/') && text.includes('not found'))
  );
}

/**
 * Distinguish permanent invalid keys, per-minute rate limits, daily quota exhaustion, and retired models.
 */
function classifyGeminiError(status, bodyText = '') {
  const text = String(bodyText || '').toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    text.includes('api_key_invalid') ||
    text.includes('api key not valid') ||
    text.includes('permission_denied')
  ) {
    return 'invalid';
  }

  if (status === 429 || text.includes('resource_exhausted')) {
    const looksDaily =
      text.includes('perday') ||
      text.includes('per_day') ||
      text.includes('daily') ||
      text.includes('requestsperday');

    return looksDaily ? 'exhausted' : 'cooldown';
  }

  if (isModelNotFoundError(status, bodyText)) {
    return 'model_not_found';
  }

  return 'transient';
}

async function recordFailure(keyId, status, bodyText) {
  const kind = classifyGeminiError(status, bodyText);
  const shortError = `[${status}] ${String(bodyText || '').slice(0, 220)}`;

  if (kind === 'model_not_found') {
    await pool.query(
      'UPDATE ai_api_keys SET last_error = ?, last_checked_at = NOW() WHERE id = ?',
      [shortError, keyId]
    );
    return kind;
  }

  if (kind === 'invalid') {
    await pool.query(
      `UPDATE ai_api_keys
       SET status = 'invalid', last_error = ?, last_checked_at = NOW()
       WHERE id = ?`,
      [shortError, keyId]
    );
    return kind;
  }

  if (kind === 'exhausted') {
    await pool.query(
      `UPDATE ai_api_keys
       SET status = 'exhausted', cooldown_until = NULL, last_error = ?, last_checked_at = NOW()
       WHERE id = ?`,
      [shortError, keyId]
    );
    return kind;
  }

  if (kind === 'cooldown') {
    const [rows] = await pool.query(
      'SELECT consecutive_429 FROM ai_api_keys WHERE id = ?',
      [keyId]
    );
    const nextCount = (rows[0]?.consecutive_429 || 0) + 1;

    if (nextCount >= 3) {
      await pool.query(
        `UPDATE ai_api_keys
         SET status = 'exhausted',
             consecutive_429 = ?,
             cooldown_until = NULL,
             last_error = ?,
             last_checked_at = NOW()
         WHERE id = ?`,
        [nextCount, shortError, keyId]
      );
      return 'exhausted';
    }

    await pool.query(
      `UPDATE ai_api_keys
       SET status = 'cooldown',
           consecutive_429 = ?,
           cooldown_until = DATE_ADD(NOW(), INTERVAL ? SECOND),
           last_error = ?,
           last_checked_at = NOW()
       WHERE id = ?`,
      [nextCount, RPM_COOLDOWN_SECONDS, shortError, keyId]
    );
    return 'cooldown';
  }

  await pool.query(
    `UPDATE ai_api_keys
     SET status = 'cooldown',
         cooldown_until = DATE_ADD(NOW(), INTERVAL ? SECOND),
         last_error = ?
     WHERE id = ?`,
    [TRANSIENT_COOLDOWN_SECONDS, shortError, keyId]
  );
  return 'transient';
}

/**
 * Send a minimal 1-token request to verify that generateContent quota is open.
 */
async function probeKey(apiKey, model = env.ai.model) {
  const candidateModels = getCandidateModels(model);
  let lastFailure = { ok: false, status: 500, text: 'No Gemini model configured' };

  for (const candidateModel of candidateModels) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      candidateModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'ok' }] }],
        generationConfig: { maxOutputTokens: 1, temperature: 0 },
      }),
    });

    if (res.ok) return { ok: true, status: res.status, model: candidateModel };
    const text = await res.text();
    lastFailure = { ok: false, status: res.status, text };

    if (!isModelNotFoundError(res.status, text)) {
      return lastFailure;
    }
  }

  return lastFailure;
}

/**
 * Verify each eligible key against Gemini BEFORE resetting it to active.
 */
async function verifyAndResetKeys({ includeInvalid = false } = {}) {
  if (activeVerificationPromise) {
    return activeVerificationPromise;
  }

  activeVerificationPromise = (async () => {
    const where = includeInvalid ? '' : "WHERE status != 'invalid'";
    const [keys] = await pool.query(
      `SELECT id, label, api_key, status FROM ai_api_keys ${where} ORDER BY id ASC`
    );

    const summary = { checked: 0, active: 0, exhausted: 0, cooldown: 0, invalid: 0 };

    for (const keyRow of keys) {
      summary.checked += 1;
      try {
        const result = await probeKey(keyRow.api_key);
        if (result.ok) {
          await pool.query(
            `UPDATE ai_api_keys
             SET status = 'active',
                 daily_requests = 0,
                 consecutive_429 = 0,
                 cooldown_until = NULL,
                 last_error = NULL,
                 last_checked_at = NOW()
             WHERE id = ?`,
            [keyRow.id]
          );
          summary.active += 1;
        } else {
          const kind = await recordFailure(keyRow.id, result.status, result.text);
          if (summary[kind] !== undefined) summary[kind] += 1;
        }
      } catch (err) {
        await pool.query(
          'UPDATE ai_api_keys SET last_error = ?, last_checked_at = NOW() WHERE id = ?',
          [String(err.message || 'Probe failed').slice(0, 220), keyRow.id]
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    console.log('[aiKeyManager] Verification complete:', summary);
    return summary;
  })();

  try {
    return await activeVerificationPromise;
  } finally {
    activeVerificationPromise = null;
  }
}

/**
 * Return safe monitoring metadata (never exposes raw API keys).
 */
async function getPoolStatus() {
  const [rows] = await pool.query(
    `SELECT id, label, api_key, status, daily_requests, cooldown_until,
            last_used_at, last_checked_at, last_error
     FROM ai_api_keys
     ORDER BY id ASC`
  );

  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    keyPreview: maskKey(row.api_key),
    status: row.status,
    dailyRequests: row.daily_requests,
    cooldownUntil: row.cooldown_until,
    lastUsedAt: row.last_used_at,
    lastCheckedAt: row.last_checked_at,
    lastError: row.last_error,
  }));
}

/**
 * Start the daily verified reset scheduler at 00:05 Pacific Time (America/Los_Angeles).
 */
function startDailyKeyResetScheduler() {
  if (schedulerStarted || !poolTableReady) return;
  schedulerStarted = true;

  cron.schedule(
    '5 0 * * *',
    async () => {
      try {
        await verifyAndResetKeys({ includeInvalid: false });
      } catch (err) {
        console.error('[aiKeyManager] Scheduled reset failed:', err);
      }
    },
    { timezone: 'America/Los_Angeles' }
  );
}

module.exports = {
  isPoolEnabled,
  syncKeysFromEnv,
  getWorkingKey,
  recordSuccess,
  recordFailure,
  verifyAndResetKeys,
  getPoolStatus,
  startDailyKeyResetScheduler,
  getCandidateModels,
  isModelNotFoundError,
};
