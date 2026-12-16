import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne, withTransaction } from '../config/db.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';
import { getPlatformOverviewStats } from '../services/analyticsService.js';
import { runSlaEscalationSweep } from '../services/slaService.js';
import { dispatchNotification, emitRealtimeEvent } from '../services/notificationService.js';
import { recordAuditLog } from '../services/auditService.js';
import { sanitizeText } from '../utils/crypto.js';

export async function getAdminOverview(req, res, next) {
  try {
    const overview = await getPlatformOverviewStats();
    const escalations = await query(
      `SELECT e.*, c.tracking_id, c.title, c.severity, c.status
       FROM escalations e
       JOIN complaints c ON e.complaint_id = c.id
       ORDER BY e.created_at DESC
       LIMIT 25`
    );
    const suspicious = await query(
      `SELECT id, tracking_id, title, suspicious_reason, status, created_at
       FROM complaints
       WHERE is_suspicious = 1 OR requires_human_review = 1
       ORDER BY created_at DESC
       LIMIT 25`
    );
    const officers = await query(
      `SELECT o.*, p.full_name, p.email, d.name AS department_name, w.name AS ward_name
       FROM officers o
       JOIN profiles p ON o.profile_id = p.id
       JOIN departments d ON o.department_id = d.id
       LEFT JOIN wards w ON o.ward_id = w.id
       ORDER BY p.full_name ASC`
    );
    const slaRules = await query(
      `SELECT s.*, cat.name AS category_name
       FROM sla_rules s
       LEFT JOIN complaint_categories cat ON s.category_id = cat.id
       ORDER BY cat.name ASC, s.severity ASC`
    );
    const auditLogs = await query(
      `SELECT a.*, p.full_name AS actor_name
       FROM audit_logs a
       LEFT JOIN profiles p ON a.actor_id = p.id
       ORDER BY a.created_at DESC
       LIMIT 40`
    );

    res.json({
      success: true,
      ...overview,
      escalations,
      suspiciousQueue: suspicious,
      officers,
      slaRules,
      auditLogs,
    });
  } catch (err) {
    next(err);
  }
}

export async function assignComplaint(req, res, next) {
  try {
    const { id } = req.params;
    const { departmentId, officerId, notes } = req.validatedBody;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');

    const dept = await queryOne('SELECT * FROM departments WHERE id = ?', [departmentId]);
    if (!dept) throw new BadRequestError('Department not found');

    const nextStatus = officerId ? 'assigned' : 'acknowledged';
    await withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE complaints
         SET department_id = ?, assigned_officer_id = ?, status = ?, version = version + 1, updated_at = datetime('now')
         WHERE id = ?`,
        [departmentId, officerId || null, nextStatus, id]
      );
      await tx.execute(
        `INSERT INTO complaint_assignments (id, complaint_id, department_id, officer_id, assigned_by, assignment_method, notes)
         VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
        [uuidv4(), id, departmentId, officerId || null, req.user.id, sanitizeText(notes || '')]
      );
      await tx.execute(
        `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv4(), id, complaint.status, nextStatus, req.user.id, notes || `Assigned to ${dept.name}`]
      );
    });

    if (officerId) {
      const off = await queryOne('SELECT profile_id FROM officers WHERE id = ?', [officerId]);
      if (off) {
        await dispatchNotification({
          userId: off.profile_id,
          complaintId: id,
          type: 'assignment',
          title: `Assigned: ${complaint.tracking_id}`,
          message: `Admin assigned "${complaint.title}" to you.`,
          dedupeKey: `manual-assign:${id}:${off.profile_id}:${Date.now()}`,
        });
      }
    }

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'COMPLAINT_ASSIGNED',
      resourceType: 'complaint',
      resourceId: id,
      ipAddress: req.ip,
      details: { departmentId, officerId },
    });

    emitRealtimeEvent(null, 'complaint:updated', {
      id,
      trackingId: complaint.tracking_id,
      status: nextStatus,
    });

    const updated = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    res.json({ success: true, complaint: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateSlaRule(req, res, next) {
  try {
    const { categoryId, severity, targetHours, warningThresholdPct } = req.validatedBody;
    await execute(
      `INSERT INTO sla_rules (id, category_id, severity, target_hours, warning_threshold_pct, is_demo_target)
       VALUES (?, ?, ?, ?, ?, 0)
       ON CONFLICT(category_id, severity) DO UPDATE SET
         target_hours = excluded.target_hours,
         warning_threshold_pct = excluded.warning_threshold_pct`,
      [`sla-${categoryId}-${severity}`, categoryId, severity, targetHours, warningThresholdPct]
    );

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'SLA_RULE_UPDATED',
      resourceType: 'sla_rule',
      resourceId: `${categoryId}:${severity}`,
      ipAddress: req.ip,
      details: { targetHours },
    });

    res.json({ success: true, message: 'SLA rule saved' });
  } catch (err) {
    next(err);
  }
}

export async function triggerEscalationCheck(req, res, next) {
  try {
    const result = await runSlaEscalationSweep();
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function moderateComment(req, res, next) {
  try {
    const { commentId } = req.params;
    const { hide } = req.body;
    await execute('UPDATE complaint_comments SET is_hidden = ? WHERE id = ?', [hide ? 1 : 0, commentId]);
    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: hide ? 'COMMENT_HIDDEN' : 'COMMENT_RESTORED',
      resourceType: 'comment',
      resourceId: commentId,
      ipAddress: req.ip,
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function listUsersAdmin(req, res, next) {
  try {
    const users = await query(
      `SELECT id, email, full_name, role, ward_id, reward_coins, contribution_level, is_active, is_demo, created_at
       FROM profiles
       WHERE deleted_at IS NULL
       ORDER BY created_at DESC
       LIMIT 100`
    );
    res.json({ success: true, users });
  } catch (err) {
    next(err);
  }
}

export async function exportComplaintsCsv(req, res, next) {
  try {
    const rows = await query(
      `SELECT c.tracking_id, c.title, c.status, c.severity, c.priority_score,
              cat.name AS category, d.name AS department, w.name AS ward,
              c.address, c.endorsement_count, c.is_demo, c.reported_at, c.resolved_at
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN wards w ON c.ward_id = w.id
       WHERE c.status <> 'draft'
       ORDER BY c.reported_at DESC`
    );

    const headers = [
      'tracking_id',
      'title',
      'status',
      'severity',
      'priority_score',
      'category',
      'department',
      'ward',
      'address',
      'endorsement_count',
      'is_demo',
      'reported_at',
      'resolved_at',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="civiccare-complaints-report.csv"');
    res.send(csvLines.join('\n'));
  } catch (err) {
    next(err);
  }
}

