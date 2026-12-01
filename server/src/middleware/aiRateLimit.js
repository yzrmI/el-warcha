const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 15;
const buckets = new Map();

/**
 * Per-user sliding-window rate limiter for AI endpoints to protect API quota.
 */
function aiRateLimit(req, res, next) {
  const key = String(req.user?.id || req.ip);
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now > entry.resetAt) {
    // Prune expired buckets occasionally so the map stays small
    if (buckets.size > 1000) {
      for (const [k, v] of buckets.entries()) {
        if (now > v.resetAt) buckets.delete(k);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }

  entry.count += 1;

  if (entry.count > MAX_REQUESTS) {
    return res.status(429).json({
      error: 'Too many AI requests. Please wait a minute and try again.',
      code: 'AI_RATE_LIMIT_EXCEEDED',
    });
  }

  return next();
}

module.exports = aiRateLimit;
