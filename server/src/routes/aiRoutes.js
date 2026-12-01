const crypto = require('crypto');
const express = require('express');
const env = require('../config/env');
const { authenticate } = require('../middleware/auth');
const { requireProjectRole } = require('../middleware/rbac');
const { AppError } = require('../middleware/errorHandler');
const aiRateLimit = require('../middleware/aiRateLimit');
const aiController = require('../controllers/aiController');

function requireAiAdminSecret(req, res, next) {
  const configured = env.ai.adminSecret;
  if (!configured) {
    return next(
      new AppError(
        'AI admin monitoring secret (AI_ADMIN_SECRET) is not configured.',
        503,
        'AI_ADMIN_NOT_CONFIGURED'
      )
    );
  }

  const provided = String(req.get('x-cron-secret') || req.get('x-admin-secret') || '');
  const expectedBuf = Buffer.from(configured);
  const providedBuf = Buffer.from(provided);

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return next(new AppError('Forbidden', 403, 'FORBIDDEN'));
  }

  return next();
}

// Mounted at /api/ai
const aiRoutes = express.Router();

// Ops / external cron monitoring routes (protected by x-cron-secret / x-admin-secret)
aiRoutes.get('/keys/status', requireAiAdminSecret, aiController.getKeysStatus);
aiRoutes.post('/keys/verify', requireAiAdminSecret, aiController.verifyKeys);

aiRoutes.use(authenticate, aiRateLimit);

aiRoutes.post(
  '/projects/:projectId/suggest-tasks',
  requireProjectRole(['LEADER']),
  aiController.suggestTasks
);

aiRoutes.post('/rewrite', aiController.rewriteDescription);
aiRoutes.post('/tasks/breakdown', aiController.breakdownTask);
aiRoutes.post('/submissions/draft-review', aiController.draftReviewFeedback);

module.exports = aiRoutes;
