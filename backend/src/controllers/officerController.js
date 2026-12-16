import { execute, query, queryOne } from '../config/db.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { ensureOfficerComplaintAccess } from '../middleware/rbac.js';
import { emitRealtimeEvent } from '../services/notificationService.js';
import { v4 as uuidv4 } from 'uuid';

export async function getOfficerDashboard(req, res, next) {
  try {
    if (!req.user.officer) {
      throw new ForbiddenError('Officer profile is not configured for this account');
    }
    const off = req.user.officer;

    const assigned = await query(
      `SELECT c.*, cat.name AS category_name, w.name AS ward_name, d.name AS department_name
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN wards w ON c.ward_id = w.id
       LEFT JOIN departments d ON c.department_id = d.id
       WHERE c.status <> 'draft'
         AND (c.assigned_officer_id = ? OR (c.department_id = ? AND c.assigned_officer_id IS NULL))
       ORDER BY c.priority_score DESC, c.sla_due_at ASC`,
      [off.id, off.departmentId]
    );

    const stats = await queryOne(
      `SELECT
         COUNT(CASE WHEN assigned_officer_id = ? THEN 1 END) AS total_assigned,
         COUNT(CASE WHEN assigned_officer_id = ? AND status IN ('resolved','citizen_verified','closed') THEN 1 END) AS resolved_by_me,
         COUNT(CASE WHEN assigned_officer_id = ? AND sla_due_at < datetime('now') AND status NOT IN ('resolved','citizen_verified','closed','rejected') THEN 1 END) AS overdue_count
       FROM complaints`,
      [off.id, off.id, off.id]
    );

    res.json({
      success: true,
      officer: off,
      stats: {
        totalAssigned: stats?.total_assigned || 0,
        resolvedByMe: stats?.resolved_by_me || 0,
        overdueCount: stats?.overdue_count || 0,
      },
      complaints: assigned,
    });
  } catch (err) {
    next(err);
  }
}

export async function acceptAssignment(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');
    ensureOfficerComplaintAccess(req.user, complaint);

    await execute(
      "UPDATE complaints SET assigned_officer_id = ?, status = 'in_progress', version = version + 1, updated_at = datetime('now') WHERE id = ?",
      [req.user.officer.id, id]
    );
    await execute(
      `INSERT INTO complaint_assignments (id, complaint_id, department_id, officer_id, assigned_by, assignment_method, accepted_at)
       VALUES (?, ?, ?, ?, ?, 'auto', datetime('now'))`,
      [uuidv4(), id, complaint.department_id, req.user.officer.id, req.user.id]
    );
    await execute(
      `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks)
       VALUES (?, ?, ?, 'in_progress', ?, 'Officer accepted assignment and started work')`,
      [uuidv4(), id, complaint.status, req.user.id]
    );

    emitRealtimeEvent(null, 'complaint:updated', {
      id,
      trackingId: complaint.tracking_id,
      status: 'in_progress',
    });

    const updated = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    res.json({ success: true, complaint: updated });
  } catch (err) {
    next(err);
  }
}

