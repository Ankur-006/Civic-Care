import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne } from '../config/db.js';
import { sendEmail } from './emailService.js';
import { logger } from '../config/logger.js';

let ioInstance = null;

export function setSocketServer(io) {
  ioInstance = io;
}

export function emitRealtimeEvent(room, event, payload) {
  if (ioInstance) {
    if (room) {
      ioInstance.to(room).emit(event, payload);
    } else {
      ioInstance.emit(event, payload);
    }
  }
}

/**
 * Creates a deduplicated notification, emits real-time Socket.IO event,
 * and attempts email delivery if enabled. Never throws to callers.
 */
export async function dispatchNotification({
  userId,
  complaintId = null,
  type,
  title,
  message,
  dedupeKey = null,
  metadata = null,
}) {
  try {
    if (!userId) return null;
    const profile = await queryOne(
      'SELECT id, email, full_name, notification_preferences FROM profiles WHERE id = ?',
      [userId]
    );
    if (!profile) return null;

    let prefs = { in_app: true, email: true, push: false, nearby_alerts: true };
    try {
      prefs = { ...prefs, ...JSON.parse(profile.notification_preferences || '{}') };
    } catch {
      // use defaults
    }

    const finalDedupeKey = dedupeKey || `${userId}:${type}:${complaintId || 'general'}:${Date.now()}`;
    const existing = await queryOne('SELECT id FROM notifications WHERE dedupe_key = ?', [finalDedupeKey]);
    if (existing) return existing;

    const notifId = uuidv4();
    await execute(
      `INSERT INTO notifications (id, user_id, complaint_id, dedupe_key, type, title, message, channel, delivery_status, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'in_app', 'sent', ?)`,
      [notifId, userId, complaintId, finalDedupeKey, type, title, message, metadata ? JSON.stringify(metadata) : null]
    );

    const notificationRecord = await queryOne('SELECT * FROM notifications WHERE id = ?', [notifId]);
    emitRealtimeEvent(`user:${userId}`, 'notification:new', notificationRecord);

    if (prefs.email && profile.email && !profile.email.endsWith('.demo')) {
      const emailId = uuidv4();
      const emailRes = await sendEmail({
        to: profile.email,
        subject: `[CivicCare] ${title}`,
        text: `${message}\n\nManage notifications in your CivicCare dashboard.`,
      });
      await execute(
        `INSERT OR IGNORE INTO notifications (id, user_id, complaint_id, dedupe_key, type, title, message, channel, delivery_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'email', ?)`,
        [
          emailId,
          userId,
          complaintId,
          `${finalDedupeKey}:email`,
          type,
          title,
          message,
          emailRes.delivered ? 'sent' : 'failed',
        ]
      );
    }

    return notificationRecord;
  } catch (err) {
    logger.warn('Notification dispatch failed softly', { userId, type, error: err.message });
    return null;
  }
}

export async function retryFailedNotifications() {
  const failed = await query(
    "SELECT n.*, p.email FROM notifications n JOIN profiles p ON n.user_id = p.id WHERE n.delivery_status = 'failed' AND n.retry_count < 3 LIMIT 20"
  );
  for (const row of failed) {
    if (row.channel === 'email') {
      const res = await sendEmail({ to: row.email, subject: `[CivicCare] ${row.title}`, text: row.message });
      await execute(
        'UPDATE notifications SET delivery_status = ?, retry_count = retry_count + 1 WHERE id = ?',
        [res.delivered ? 'sent' : 'failed', row.id]
      );
    }
  }
}

