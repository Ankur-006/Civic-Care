import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne } from '../config/db.js';
import { dispatchNotification } from './notificationService.js';

function resolveLevel(coins) {
  if (coins >= 500) return 'Civic Champion';
  if (coins >= 350) return 'Infrastructure Sentinel';
  if (coins >= 200) return 'Neighborhood Guardian';
  if (coins >= 50) return 'Active Citizen';
  return 'Civic Starter';
}

/**
 * Awards reward coins idempotently ONLY for verified contributions.
 * Prevents duplicate transactions via unique idempotency_key.
 */
export async function awardCivicPoints({
  userId,
  complaintId = null,
  points,
  reason,
  idempotencyKey,
}) {
  if (!userId || !points || points <= 0 || !idempotencyKey) return null;

  const existing = await queryOne(
    'SELECT id FROM reward_transactions WHERE idempotency_key = ?',
    [idempotencyKey]
  );
  if (existing) return existing;

  const txId = uuidv4();
  await execute(
    `INSERT INTO reward_transactions (id, user_id, complaint_id, idempotency_key, points, reason)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [txId, userId, complaintId, idempotencyKey, points, reason]
  );

  await execute(
    'UPDATE profiles SET reward_coins = reward_coins + ?, updated_at = datetime(\'now\') WHERE id = ?',
    [points, userId]
  );

  const updated = await queryOne('SELECT reward_coins FROM profiles WHERE id = ?', [userId]);
  const newCoins = updated?.reward_coins || 0;
  const level = resolveLevel(newCoins);

  await execute('UPDATE profiles SET contribution_level = ? WHERE id = ?', [level, userId]);

  // Check and unlock eligible achievements
  const achievements = await query(
    'SELECT * FROM achievements WHERE points_threshold <= ?',
    [newCoins]
  );
  for (const ach of achievements) {
    const already = await queryOne(
      'SELECT id FROM user_achievements WHERE user_id = ? AND achievement_id = ?',
      [userId, ach.id]
    );
    if (!already) {
      await execute(
        'INSERT OR IGNORE INTO user_achievements (id, user_id, achievement_id) VALUES (?, ?, ?)',
        [uuidv4(), userId, ach.id]
      );
      await dispatchNotification({
        userId,
        type: 'achievement',
        title: `Badge Unlocked: ${ach.title}`,
        message: `${ach.description} (+${points} Civic Coins)`,
        dedupeKey: `ach:${userId}:${ach.id}`,
      });
    }
  }

  return { txId, points, newCoins, level };
}

