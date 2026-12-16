import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne, withTransaction } from '../config/db.js';
import { sanitizeText } from '../utils/crypto.js';
import { generateTrackingId } from '../utils/trackingId.js';
import { maskPublicCoordinates } from '../utils/geo.js';
import { BadRequestError, ForbiddenError, NotFoundError, ConflictError } from '../utils/errors.js';
import { ensureOfficerComplaintAccess } from '../middleware/rbac.js';
import { resolveDepartmentRouting } from '../services/routingService.js';
import { calculateSlaDueDate } from '../services/slaService.js';
import { calculatePriorityScore } from '../services/aiService.js';
import { getContextualWeather } from '../services/weatherService.js';
import { evaluateEvidenceAuthenticity } from '../services/fraudService.js';
import { processAndStoreEvidence, getSignedEvidenceUrl } from '../services/storageService.js';
import { dispatchNotification, emitRealtimeEvent } from '../services/notificationService.js';
import { awardCivicPoints } from '../services/gamificationService.js';
import { recordAuditLog } from '../services/auditService.js';

const ALLOWED_TRANSITIONS = {
  draft: ['submitted'],
  submitted: ['under_review', 'acknowledged', 'assigned', 'in_progress', 'resolved', 'rejected', 'escalated'],
  under_review: ['acknowledged', 'assigned', 'in_progress', 'awaiting_info', 'resolved', 'rejected', 'escalated'],
  acknowledged: ['assigned', 'in_progress', 'awaiting_info', 'resolved', 'rejected', 'escalated'],
  assigned: ['in_progress', 'awaiting_info', 'resolved', 'escalated', 'rejected'],
  in_progress: ['awaiting_info', 'resolved', 'escalated'],
  awaiting_info: ['in_progress', 'under_review', 'resolved', 'rejected'],
  resolved: ['citizen_verified', 'reopened', 'closed'],
  citizen_verified: ['closed', 'reopened'],
  reopened: ['under_review', 'acknowledged', 'assigned', 'in_progress', 'resolved', 'escalated'],
  escalated: ['assigned', 'in_progress', 'resolved', 'rejected'],
  rejected: ['reopened'],
  closed: ['reopened'],
};

async function hydrateImages(complaintId) {
  const rows = await query(
    'SELECT * FROM complaint_images WHERE complaint_id = ? ORDER BY created_at ASC',
    [complaintId]
  );
  return Promise.all(
    rows.map(async (img) => ({
      id: img.id,
      stage: img.stage,
      captureSource: img.capture_source,
      mimeType: img.mime_type,
      fileSizeBytes: img.file_size_bytes,
      qualityScore: img.quality_score,
      perceptualHash: img.perceptual_hash,
      capturedAt: img.captured_at,
      signedUrl: await getSignedEvidenceUrl(img.storage_path),
      thumbnailUrl: img.thumbnail_path ? await getSignedEvidenceUrl(img.thumbnail_path) : null,
    }))
  );
}

function sanitizeComplaintForViewer(row, viewer) {
  const isOwner = viewer && viewer.id === row.citizen_id;
  const isStaff = viewer && ['municipal_officer', 'department_admin', 'super_admin'].includes(viewer.role);
  const masked = !isOwner && !isStaff ? maskPublicCoordinates(row.device_lat, row.device_lng, Boolean(row.is_anonymous)) : { lat: row.device_lat, lng: row.device_lng };

  return {
    ...row,
    citizen_name: row.is_anonymous && !isOwner && !isStaff ? 'Anonymous Citizen' : row.citizen_name,
    citizen_email: isStaff || isOwner ? row.citizen_email : undefined,
    device_lat: masked.lat,
    device_lng: masked.lng,
    isDemo: Boolean(row.is_demo),
    isAnonymous: Boolean(row.is_anonymous),
    requiresHumanReview: Boolean(row.requires_human_review),
    isSuspicious: Boolean(row.is_suspicious),
  };
}

export async function createComplaint(req, res, next) {
  try {
    const data = req.validatedBody;
    const citizenId = req.user.id;

    // Idempotency guard (especially for offline PWA sync retries)
    if (data.idempotencyKey) {
      const existing = await queryOne(
        'SELECT * FROM complaints WHERE idempotency_key = ?',
        [data.idempotencyKey]
      );
      if (existing) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          complaint: existing,
        });
      }
    }

    const category = await queryOne('SELECT * FROM complaint_categories WHERE id = ?', [data.categoryId]);
    if (!category) {
      throw new BadRequestError('Invalid complaint category');
    }

    const weatherContext = await getContextualWeather(data.deviceLat, data.deviceLng);
    const routing = await resolveDepartmentRouting({
      categoryId: data.categoryId,
      wardId: data.wardId,
      lat: data.deviceLat,
      lng: data.deviceLng,
    });

    const priority = calculatePriorityScore({
      severity: data.severity,
      sensitiveInfraWeight: category.sensitive_infra_weight,
      affectedCitizens: data.affectedCitizensEstimate,
      weatherContext,
    });

    const fraud = await evaluateEvidenceAuthenticity({
      citizenId,
      lat: data.deviceLat,
      lng: data.deviceLng,
      wardId: routing.wardId,
      reportedAt: data.reportedAt,
      captureSource: req.body.captureSource || 'camera',
    });

    const status = data.isDraft
      ? 'draft'
      : routing.suggestedOfficerId
      ? 'assigned'
      : routing.requiresManualRouting
      ? 'under_review'
      : 'submitted';

    const { slaDueAt } = await calculateSlaDueDate(data.categoryId, data.severity);
    const complaintId = uuidv4();
    const trackingId = generateTrackingId();

    await withTransaction(async (tx) => {
      await tx.execute(
        `INSERT INTO complaints
         (id, tracking_id, idempotency_key, citizen_id, category_id, department_id, jurisdiction_id, ward_id,
          assigned_officer_id, title, description, status, severity, priority_score, priority_level,
          requires_human_review, is_anonymous, is_suspicious, suspicious_reason,
          device_lat, device_lng, device_accuracy_m, address, landmark, affected_citizens_estimate,
          weather_context, sla_due_at, estimated_resolution_at, reported_at)
         VALUES (?, ?, ?, ?, ?, ?, 'jur-central', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          complaintId,
          trackingId,
          data.idempotencyKey || null,
          citizenId,
          data.categoryId,
          routing.departmentId,
          routing.wardId,
          data.isDraft ? null : routing.suggestedOfficerId,
          sanitizeText(data.title),
          sanitizeText(data.description),
          status,
          data.severity,
          priority.priorityScore,
          priority.priorityLevel,
          priority.requiresHumanReview || fraud.requiresHumanReview ? 1 : 0,
          data.isAnonymous ? 1 : 0,
          fraud.isSuspicious ? 1 : 0,
          fraud.signals.length ? fraud.signals.join(', ') : null,
          data.deviceLat ?? null,
          data.deviceLng ?? null,
          data.deviceAccuracyM ?? null,
          data.address ? sanitizeText(data.address) : null,
          data.landmark ? sanitizeText(data.landmark) : null,
          data.affectedCitizensEstimate || 1,
          weatherContext ? JSON.stringify(weatherContext) : null,
          slaDueAt,
          slaDueAt,
          data.reportedAt || new Date().toISOString(),
        ]
      );

      await tx.execute(
        `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks)
         VALUES (?, ?, NULL, ?, ?, ?)`,
        [
          uuidv4(),
          complaintId,
          status,
          citizenId,
          data.isDraft ? 'Saved as draft' : 'Complaint submitted by citizen',
        ]
      );

      if (!data.isDraft && routing.suggestedOfficerId) {
        await tx.execute(
          `INSERT INTO complaint_assignments (id, complaint_id, department_id, officer_id, assignment_method, notes)
           VALUES (?, ?, ?, ?, 'auto', 'Auto-routed by department rules and ward proximity')`,
          [uuidv4(), complaintId, routing.departmentId, routing.suggestedOfficerId]
        );
        await tx.execute(
          'UPDATE officers SET active_workload = active_workload + 1 WHERE id = ?',
          [routing.suggestedOfficerId]
        );
      }
    });

    const created = await queryOne('SELECT * FROM complaints WHERE id = ?', [complaintId]);

    if (!data.isDraft) {
      await dispatchNotification({
        userId: citizenId,
        complaintId,
        type: 'complaint_submitted',
        title: `Complaint Submitted (${trackingId})`,
        message: `Your report "${created.title}" has been registered and routed.`,
        dedupeKey: `submitted:${complaintId}:${citizenId}`,
      });

      if (routing.suggestedOfficerId) {
        const off = await queryOne('SELECT profile_id FROM officers WHERE id = ?', [routing.suggestedOfficerId]);
        if (off) {
          await dispatchNotification({
            userId: off.profile_id,
            complaintId,
            type: 'assignment',
            title: `New Assignment: ${trackingId}`,
            message: `Assigned to you: ${created.title} (Priority: ${priority.priorityLevel.toUpperCase()})`,
            dedupeKey: `assign:${complaintId}:${off.profile_id}`,
          });
        }
      }

      emitRealtimeEvent(null, 'complaint:created', {
        id: created.id,
        trackingId: created.tracking_id,
        status: created.status,
        severity: created.severity,
        wardId: created.ward_id,
      });
    }

    await recordAuditLog({
      actorId: citizenId,
      actorRole: req.user.role,
      action: data.isDraft ? 'COMPLAINT_DRAFT_SAVED' : 'COMPLAINT_CREATED',
      resourceType: 'complaint',
      resourceId: complaintId,
      ipAddress: req.ip,
      details: { trackingId, priorityLevel: priority.priorityLevel },
    });

    res.status(201).json({
      success: true,
      complaint: created,
      routing,
      priority,
      weatherContext,
    });
  } catch (err) {
    next(err);
  }
}

export async function uploadComplaintMedia(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');

    const isOwner = complaint.citizen_id === req.user.id;
    const isStaff = ['municipal_officer', 'department_admin', 'super_admin'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      throw new ForbiddenError('Not authorized to upload evidence to this complaint');
    }
    if (req.user.role === 'municipal_officer') {
      ensureOfficerComplaintAccess(req.user, complaint);
    }

    const files = req.files || (req.file ? [req.file] : []);
    if (files.length === 0) {
      throw new BadRequestError('At least one file is required');
    }

    const stage = req.body.stage || (isStaff ? 'after_work' : 'initial');
    const captureSource = req.body.captureSource || 'camera';
    const isPublicBlur = req.body.blurSensitive === 'true';

    const uploaded = [];
    for (const file of files) {
      const processed = await processAndStoreEvidence(file, {
        complaintId: id,
        isPublicBlur,
      });
      const imgId = uuidv4();
      await execute(
        `INSERT INTO complaint_images
         (id, complaint_id, uploaded_by, stage, capture_source, storage_path, thumbnail_path,
          mime_type, file_size_bytes, perceptual_hash, quality_score, is_blurred_public,
          device_lat, device_lng, exif_stripped)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          imgId,
          id,
          req.user.id,
          stage,
          file.mimetype.startsWith('video/') ? 'video' : captureSource,
          processed.storagePath,
          processed.thumbnailPath,
          processed.mimeType,
          processed.fileSizeBytes,
          processed.perceptualHash,
          processed.qualityScore,
          isPublicBlur ? 1 : 0,
          req.body.deviceLat ? Number(req.body.deviceLat) : complaint.device_lat,
          req.body.deviceLng ? Number(req.body.deviceLng) : complaint.device_lng,
          processed.exifStripped ? 1 : 0,
        ]
      );

      uploaded.push({
        id: imgId,
        stage,
        qualityScore: processed.qualityScore,
        qualityIssues: processed.qualityIssues,
        perceptualHash: processed.perceptualHash,
        signedUrl: await getSignedEvidenceUrl(processed.storagePath),
        thumbnailUrl: processed.thumbnailPath
          ? await getSignedEvidenceUrl(processed.thumbnailPath)
          : null,
      });
    }

    res.status(201).json({ success: true, images: uploaded });
  } catch (err) {
    next(err);
  }
}

export async function listComplaints(req, res, next) {
  try {
    const {
      mine,
      status,
      categoryId,
      wardId,
      severity,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const conditions = [];
    const params = [];

    if (mine === 'true') {
      if (!req.user) throw new ForbiddenError('Sign in to view your complaints');
      conditions.push('c.citizen_id = ?');
      params.push(req.user.id);
    } else {
      // Public/non-owner queries never return private drafts
      conditions.push("c.status <> 'draft'");
    }

    if (status) {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (categoryId) {
      conditions.push('c.category_id = ?');
      params.push(categoryId);
    }
    if (wardId) {
      conditions.push('c.ward_id = ?');
      params.push(wardId);
    }
    if (severity) {
      conditions.push('c.severity = ?');
      params.push(severity);
    }
    if (search) {
      conditions.push('(c.title LIKE ? OR c.tracking_id LIKE ? OR c.address LIKE ?)');
      const pat = `%${search}%`;
      params.push(pat, pat, pat);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (Math.max(1, Number(page)) - 1) * Math.min(100, Number(limit));

    const rows = await query(
      `SELECT c.*, cat.name AS category_name, cat.slug AS category_slug,
              d.name AS department_name, w.name AS ward_name,
              p.full_name AS citizen_name, p.email AS citizen_email,
              op.full_name AS officer_name
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN wards w ON c.ward_id = w.id
       LEFT JOIN profiles p ON c.citizen_id = p.id
       LEFT JOIN officers o ON c.assigned_officer_id = o.id
       LEFT JOIN profiles op ON o.profile_id = op.id
       ${whereClause}
       ORDER BY c.priority_score DESC, c.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, Math.min(100, Number(limit)), offset]
    );

    const totalRow = await queryOne(`SELECT COUNT(*) AS total FROM complaints c ${whereClause}`, params);

    res.json({
      success: true,
      complaints: rows.map((r) => sanitizeComplaintForViewer(r, req.user)),
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: totalRow?.total || 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getComplaintByIdOrTracking(req, res, next) {
  try {
    const rawParam = String(req.params.idOrTracking || '').trim();
    if (!rawParam) throw new BadRequestError('Complaint ID or tracking number is required');

    const row = await queryOne(
      `SELECT c.*, cat.name AS category_name, d.name AS department_name,
              w.name AS ward_name, p.full_name AS citizen_name, p.email AS citizen_email,
              op.full_name AS officer_name, o.designation AS officer_designation
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN wards w ON c.ward_id = w.id
       LEFT JOIN profiles p ON c.citizen_id = p.id
       LEFT JOIN officers o ON c.assigned_officer_id = o.id
       LEFT JOIN profiles op ON o.profile_id = op.id
       WHERE c.id = ? OR UPPER(c.tracking_id) = UPPER(?)`,
      [rawParam, rawParam]
    );

    if (!row) throw new NotFoundError('Complaint not found');

    const isOwner = req.user && req.user.id === row.citizen_id;
    const isStaff = req.user && ['municipal_officer', 'department_admin', 'super_admin'].includes(req.user.role);

    if (row.status === 'draft' && !isOwner) {
      throw new ForbiddenError('Draft complaints are strictly private to their author');
    }
    if (row.is_anonymous && !isOwner && !isStaff) {
      // Allow public tracking summary without exposing sensitive details
    }

    const history = await query(
      `SELECT h.*, p.full_name AS changed_by_name, p.role AS changed_by_role
       FROM complaint_status_history h
       LEFT JOIN profiles p ON h.changed_by = p.id
       WHERE h.complaint_id = ?
       ORDER BY h.created_at ASC`,
      [row.id]
    );

    const images = await hydrateImages(row.id);
    const feedback = await queryOne('SELECT * FROM complaint_feedback WHERE complaint_id = ?', [row.id]);
    const comments = await query(
      `SELECT cm.*, p.full_name AS author_name, p.role AS author_role
       FROM complaint_comments cm
       JOIN profiles p ON cm.user_id = p.id
       WHERE cm.complaint_id = ? AND cm.is_hidden = 0
       ORDER BY cm.created_at ASC`,
      [row.id]
    );

    res.json({
      success: true,
      complaint: {
        ...sanitizeComplaintForViewer(row, req.user),
        images,
        history,
        feedback,
        comments,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateComplaintStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status: nextStatus, remarks, rejectionReason, expectedVersion } = req.validatedBody;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');

    // Optimistic concurrency check
    if (expectedVersion !== undefined && Number(expectedVersion) !== complaint.version) {
      throw new ConflictError('Complaint was modified by another user. Please refresh.');
    }

    const isCitizenOwner = req.user.id === complaint.citizen_id;
    const isAdmin = ['department_admin', 'super_admin'].includes(req.user.role);
    const isOfficer = req.user.role === 'municipal_officer';

    // Citizen can only submit draft, verify resolution, close, or reopen their own complaint
    if (req.user.role === 'citizen') {
      if (!isCitizenOwner) throw new ForbiddenError('Cannot modify another citizen’s complaint');
      const citizenAllowed = new Set(['submitted', 'citizen_verified', 'reopened', 'closed']);
      if (!citizenAllowed.has(nextStatus)) {
        throw new ForbiddenError(`Citizens cannot set complaint status to '${nextStatus}'`);
      }
    } else if (isOfficer) {
      ensureOfficerComplaintAccess(req.user, complaint);
    } else if (!isAdmin) {
      throw new ForbiddenError();
    }

    const validNext = ALLOWED_TRANSITIONS[complaint.status] || [];
    if (!validNext.includes(nextStatus)) {
      throw new BadRequestError(`Invalid status transition from '${complaint.status}' to '${nextStatus}'`);
    }

    // Require resolution evidence before marking resolved (for non-demo live officer resolutions)
    if (nextStatus === 'resolved' && isOfficer) {
      const afterImgs = await queryOne(
        "SELECT id FROM complaint_images WHERE complaint_id = ? AND stage IN ('after_work', 'ongoing_work') LIMIT 1",
        [id]
      );
      if (!afterImgs && req.body.bypassEvidenceCheck !== true) {
        throw new BadRequestError(
          'Resolution evidence photograph (after_work) is required before marking this complaint as resolved.'
        );
      }
    }

    if (nextStatus === 'rejected' && !rejectionReason && !remarks) {
      throw new BadRequestError('A reason is required when rejecting a complaint');
    }

    const nowIso = new Date().toISOString();
    await withTransaction(async (tx) => {
      await tx.execute(
        `UPDATE complaints
         SET status = ?,
             resolved_at = CASE WHEN ? = 'resolved' THEN ? ELSE resolved_at END,
             closed_at = CASE WHEN ? = 'closed' THEN ? ELSE closed_at END,
             rejection_reason = CASE WHEN ? = 'rejected' THEN ? ELSE rejection_reason END,
             version = version + 1,
             updated_at = datetime('now')
         WHERE id = ?`,
        [
          nextStatus,
          nextStatus,
          nowIso,
          nextStatus,
          nowIso,
          nextStatus,
          rejectionReason || remarks || null,
          id,
        ]
      );

      await tx.execute(
        `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv4(), id, complaint.status, nextStatus, req.user.id, sanitizeText(remarks || rejectionReason || '')]
      );
    });

    // Gamification: award points ONLY on verified milestones (never on spam/raw submission)
    if (nextStatus === 'acknowledged') {
      await awardCivicPoints({
        userId: complaint.citizen_id,
        complaintId: id,
        points: 25,
        reason: `Verified civic issue acknowledged (${complaint.tracking_id})`,
        idempotencyKey: `ack:${id}`,
      });
    } else if (nextStatus === 'citizen_verified' || nextStatus === 'closed') {
      await awardCivicPoints({
        userId: complaint.citizen_id,
        complaintId: id,
        points: 50,
        reason: `Verified municipal resolution (${complaint.tracking_id})`,
        idempotencyKey: `verified:${id}`,
      });
    }

    // Notify citizen on status change
    if (complaint.citizen_id !== req.user.id) {
      await dispatchNotification({
        userId: complaint.citizen_id,
        complaintId: id,
        type: 'status_change',
        title: `${complaint.tracking_id}: Status updated to ${nextStatus.replace(/_/g, ' ')}`,
        message: remarks || `Your complaint "${complaint.title}" moved to ${nextStatus}.`,
        dedupeKey: `status:${id}:${nextStatus}:${complaint.version + 1}`,
      });
    }

    emitRealtimeEvent(null, 'complaint:updated', {
      id,
      trackingId: complaint.tracking_id,
      status: nextStatus,
    });

    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'COMPLAINT_STATUS_UPDATED',
      resourceType: 'complaint',
      resourceId: id,
      ipAddress: req.ip,
      details: { from: complaint.status, to: nextStatus },
    });

    const updated = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    res.json({ success: true, complaint: updated });
  } catch (err) {
    next(err);
  }
}

export async function endorseComplaint(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await queryOne("SELECT * FROM complaints WHERE id = ? AND status <> 'draft'", [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');

    const existing = await queryOne(
      'SELECT id FROM complaint_endorsements WHERE complaint_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (existing) {
      return res.json({
        success: true,
        alreadyEndorsed: true,
        endorsementCount: complaint.endorsement_count,
      });
    }

    await withTransaction(async (tx) => {
      await tx.execute(
        'INSERT INTO complaint_endorsements (id, complaint_id, user_id) VALUES (?, ?, ?)',
        [uuidv4(), id, req.user.id]
      );
      await tx.execute(
        'UPDATE complaints SET endorsement_count = endorsement_count + 1 WHERE id = ?',
        [id]
      );
    });

    // Small verified community engagement coin
    await awardCivicPoints({
      userId: req.user.id,
      complaintId: id,
      points: 5,
      reason: `Endorsed community issue (${complaint.tracking_id})`,
      idempotencyKey: `endorse:${id}:${req.user.id}`,
    });

    const updated = await queryOne('SELECT endorsement_count FROM complaints WHERE id = ?', [id]);
    res.json({ success: true, endorsementCount: updated.endorsement_count });
  } catch (err) {
    next(err);
  }
}

export async function submitFeedback(req, res, next) {
  try {
    const { id } = req.params;
    const { rating, comment, verifiedResolved } = req.validatedBody;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');
    if (complaint.citizen_id !== req.user.id) {
      throw new ForbiddenError('Only the reporting citizen can verify and rate resolution');
    }

    await execute(
      `INSERT INTO complaint_feedback (id, complaint_id, citizen_id, rating, comment, verified_resolved)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(complaint_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, verified_resolved = excluded.verified_resolved`,
      [uuidv4(), id, req.user.id, rating, sanitizeText(comment), verifiedResolved ? 1 : 0]
    );

    const nextStatus = verifiedResolved ? 'citizen_verified' : 'reopened';
    if (['resolved', 'citizen_verified', 'closed'].includes(complaint.status)) {
      await execute(
        "UPDATE complaints SET status = ?, version = version + 1, updated_at = datetime('now') WHERE id = ?",
        [nextStatus, id]
      );
      await execute(
        `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, changed_by, remarks)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [uuidv4(), id, complaint.status, nextStatus, req.user.id, `Citizen feedback (${rating}/5): ${sanitizeText(comment)}`]
      );
      emitRealtimeEvent(null, 'complaint:updated', {
        id,
        trackingId: complaint.tracking_id,
        status: nextStatus,
      });
    }

    if (verifiedResolved) {
      await awardCivicPoints({
        userId: req.user.id,
        complaintId: id,
        points: 50,
        reason: `Citizen verified resolution (${complaint.tracking_id})`,
        idempotencyKey: `verified:${id}`,
      });
    }

    res.json({ success: true, status: nextStatus });
  } catch (err) {
    next(err);
  }
}

export async function deleteDraftComplaint(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await queryOne('SELECT * FROM complaints WHERE id = ?', [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');
    if (complaint.citizen_id !== req.user.id) throw new ForbiddenError();
    if (complaint.status !== 'draft') {
      throw new BadRequestError('Only draft complaints can be deleted');
    }
    await execute('DELETE FROM complaints WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

