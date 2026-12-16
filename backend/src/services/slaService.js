import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne } from '../config/db.js';
import { dispatchNotification } from './notificationService.js';

const FALLBACK_HOURS = { critical: 6, high: 24, medium: 72, low: 168 };

export async function calculateSlaDueDate(categoryId, severity, fromDate = new Date()) {
  const rule = await queryOne(
    'SELECT target_hours FROM sla_rules WHERE category_id = ? AND severity = ?',
    [categoryId, severity]
  );
  const targetHours = rule?.target_hours || FALLBACK_HOURS[severity] || 72;
  const due = new Date(fromDate.getTime() + targetHours * 3600 * 1000);
  return {
    targetHours,
    slaDueAt: due.toISOString(),
  };
}

/**
 * Checks open complaints against SLA deadlines, escalates overdue items,
 * and notifies officers / senior authorities.
 */
export async function runSlaEscalationSweep() {
  const nowIso = new Date().toISOString();
  const overdue = await query(
    `SELECT c.*, o.profile_id AS officer_profile_id
     FROM complaints c
     LEFT JOIN officers o ON c.assigned_officer_id = o.id
     WHERE c.status IN ('submitted', 'under_review', 'acknowledged', 'assigned', 'in_progress', 'reopened')
       AND c.sla_due_at IS NOT NULL
       AND c.sla_due_at < ?`,
    [nowIso]
  );

  let escalatedCount = 0;
  for (const c of overdue) {
    const existingEsc = await queryOne(
      'SELECT id FROM escalations WHERE complaint_id = ? AND resolved_at IS NULL',
      [c.id]
    );
    if (existingEsc) continue;

    const escalatedToRole = c.priority_level === 'critical' ? 'super_admin' : 'department_admin';
    await execute(
      `INSERT INTO escalations (id, complaint_id, level, escalated_to_role, reason)
       VALUES (?, ?, 1, ?, ?)`,
      [uuidv4(), c.id, escalatedToRole, `SLA deadline (${c.sla_due_at}) breached`]
    );

    await execute(
      "UPDATE complaints SET status = 'escalated', updated_at = datetime('now') WHERE id = ?",
      [c.id]
    );

    await execute(
      `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, remarks)
       VALUES (?, ?, ?, 'escalated', 'Automatically escalated due to SLA deadline breach')`,
      [uuidv4(), c.id, c.status]
    );

    // Notify admins
    const admins = await query('SELECT id FROM profiles WHERE role = ? AND is_active = 1', [escalatedToRole]);
    for (const adm of admins) {
      await dispatchNotification({
        userId: adm.id,
        complaintId: c.id,
        type: 'escalation',
        title: `SLA Escalation: ${c.tracking_id}`,
        message: `Complaint "${c.title}" exceeded its SLA target and has been escalated.`,
        dedupeKey: `esc:${c.id}:lvl1:${adm.id}`,
      });
    }
    escalatedCount++;
  }

  return { checked: overdue.length, escalatedCount };
}

