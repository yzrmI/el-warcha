const { z } = require('zod');
const { parsePositiveInt, assertProjectMembership } = require('../middleware/rbac');
const notificationService = require('../services/notificationService');
const realtimeService = require('../services/realtimeService');

const listNotificationsQuerySchema = z.object({
  unread_only: z
    .preprocess((val) => {
      if (val === undefined || val === '') return false;
      if (val === true || val === 'true' || val === '1') return true;
      if (val === false || val === 'false' || val === '0') return false;
      return val;
    }, z.boolean({ invalid_type_error: 'unread_only must be a boolean (true or false)' }))
    .default(false),
});

async function listNotifications(req, res, next) {
  try {
    const { unread_only } = listNotificationsQuerySchema.parse(req.query || {});
    const notifications = await notificationService.listUserNotifications(req.user.id, {
      unread_only,
    });
    res.status(200).json(notifications);
  } catch (err) {
    next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const notificationId = parsePositiveInt(req.params.id, 'id', 'INVALID_NOTIFICATION_ID');
    const updated = await notificationService.markNotificationAsRead(
      notificationId,
      req.user.id
    );
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

async function stream(req, res, next) {
  try {
    let projectId = null;
    if (req.query.projectId !== undefined && req.query.projectId !== '') {
      projectId = parsePositiveInt(req.query.projectId, 'projectId', 'INVALID_PROJECT_ID');
      await assertProjectMembership(projectId, req.user.id, ['LEADER', 'MEMBER']);
    }
    realtimeService.subscribe(req, res, req.user.id, projectId);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listNotifications,
  markAsRead,
  stream,
};
