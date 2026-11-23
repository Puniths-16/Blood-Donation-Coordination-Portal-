import { Router } from 'express';
import { requireAuth } from '../auth.ts';
import {
  db,
  syncDonorFreshnessNotifications,
  toSafeNotification,
  type DbNotificationRow,
} from '../db.ts';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

/**
 * GET /api/notifications
 * Returns in-app notifications strictly scoped to the authenticated user (User/Donor, Hospital, or Admin).
 */
notificationRouter.get('/', (req, res) => {
  const userId = req.user!.userId;

  // Keep donor freshness alerts synced into the in-app notification center
  if (req.user!.role === 'user') {
    syncDonorFreshnessNotifications(userId);
  }

  const rows = db
    .prepare(
      `
      SELECT *
      FROM notifications
      WHERE recipient_id = ?
      ORDER BY created_at DESC, rowid DESC
      LIMIT 60
    `,
    )
    .all(userId) as DbNotificationRow[];

  const unreadRow = db
    .prepare('SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = ? AND is_read = 0')
    .get(userId) as { count: number };

  res.json({
    notifications: rows.map(toSafeNotification),
    unreadCount: unreadRow.count,
  });
});

/**
 * PATCH /api/notifications/read-all
 * Marks all notifications belonging to the authenticated user as read.
 */
notificationRouter.patch('/read-all', (req, res) => {
  const userId = req.user!.userId;
  db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND is_read = 0').run(
    userId,
  );
  res.json({ message: 'All notifications marked as read.', unreadCount: 0 });
});

/**
 * PATCH /api/notifications/:notificationId/read
 * Marks a single notification owned by the authenticated user as read.
 */
notificationRouter.patch('/:notificationId/read', (req, res) => {
  const userId = req.user!.userId;
  const notificationId = String(req.params.notificationId || '').trim();

  const existing = db
    .prepare('SELECT * FROM notifications WHERE notification_id = ? LIMIT 1')
    .get(notificationId) as DbNotificationRow | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }

  if (existing.recipient_id !== userId) {
    res.status(403).json({ error: 'You are not authorized to modify this notification.' });
    return;
  }

  db.prepare('UPDATE notifications SET is_read = 1 WHERE notification_id = ?').run(notificationId);

  const unreadRow = db
    .prepare('SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = ? AND is_read = 0')
    .get(userId) as { count: number };

  const updated = db
    .prepare('SELECT * FROM notifications WHERE notification_id = ? LIMIT 1')
    .get(notificationId) as DbNotificationRow;

  res.json({
    notification: toSafeNotification(updated),
    unreadCount: unreadRow.count,
  });
});
