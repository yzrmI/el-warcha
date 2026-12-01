const { z } = require('zod');
const aiService = require('../services/aiService');
const aiKeyManager = require('../services/aiKeyManager');

const suggestTasksSchema = z.object({
  count: z.coerce.number().int().min(1).max(10).default(5),
  focus: z.string().trim().max(300).optional().default(''),
  lang: z.enum(['en', 'fr']).default('en'),
});

const rewriteSchema = z.object({
  targetType: z.enum(['project', 'mini_project', 'task']).default('task'),
  mode: z.enum(['generate', 'rewrite', 'expand', 'shorten']).default('rewrite'),
  title: z.string().max(200).optional().default(''),
  description: z.string().max(4000).optional().default(''),
  context: z.string().max(2000).optional().default(''),
  lang: z.enum(['en', 'fr']).default('en'),
});

const breakdownSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().max(4000).optional().default(''),
  projectContext: z.string().max(2000).optional().default(''),
  lang: z.enum(['en', 'fr']).default('en'),
});

const draftReviewSchema = z.object({
  taskTitle: z.string().trim().min(1, 'Task title is required').max(200),
  submissionNotes: z.string().max(4000).optional().default(''),
  decision: z.enum(['ACCEPTED', 'REJECTED']).default('REJECTED'),
  leaderNotes: z.string().max(2000).optional().default(''),
  lang: z.enum(['en', 'fr']).default('en'),
});

async function suggestTasks(req, res, next) {
  try {
    const payload = suggestTasksSchema.parse(req.body || {});
    const tasks = await aiService.suggestTasksForProject({
      projectId: req.projectId,
      ...payload,
    });
    res.status(200).json({ tasks });
  } catch (err) {
    next(err);
  }
}

async function rewriteDescription(req, res, next) {
  try {
    const payload = rewriteSchema.parse(req.body || {});
    const result = await aiService.rewriteDescription(payload);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function breakdownTask(req, res, next) {
  try {
    const payload = breakdownSchema.parse(req.body || {});
    const result = await aiService.breakdownTask(payload);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function draftReviewFeedback(req, res, next) {
  try {
    const payload = draftReviewSchema.parse(req.body || {});
    const result = await aiService.draftReviewFeedback(payload);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getKeysStatus(req, res, next) {
  try {
    const keys = await aiKeyManager.getPoolStatus();
    const activeKey = keys.find((k) => k.status === 'active') || null;
    res.status(200).json({
      currentActiveKey: activeKey ? activeKey.label : null,
      counts: {
        total: keys.length,
        active: keys.filter((k) => k.status === 'active').length,
        cooldown: keys.filter((k) => k.status === 'cooldown').length,
        exhausted: keys.filter((k) => k.status === 'exhausted').length,
        invalid: keys.filter((k) => k.status === 'invalid').length,
      },
      keys,
    });
  } catch (err) {
    next(err);
  }
}

async function verifyKeys(req, res, next) {
  try {
    const summary = await aiKeyManager.verifyAndResetKeys({
      includeInvalid: Boolean(req.body?.includeInvalid),
    });
    res.status(200).json({ message: 'Key verification completed.', summary });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  suggestTasks,
  rewriteDescription,
  breakdownTask,
  draftReviewFeedback,
  getKeysStatus,
  verifyKeys,
};
