const { z } = require('zod');
const { parsePositiveInt } = require('../middleware/rbac');
const notificationService = require('../services/notificationService');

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

module.exports = {
  listNotifications,
  markAsRead,
};
