import { query, queryOne } from '../config/db.js';
import { findNearestWard } from '../utils/geo.js';

/**
 * Automatically suggests department, ward, and least-loaded field officer
 * using configurable routing_rules and spatial ward lookup.
 */
export async function resolveDepartmentRouting({ categoryId, wardId = null, lat = null, lng = null }) {
  let resolvedWardId = wardId;
  let wardMatchInfo = null;

  if (!resolvedWardId && lat != null && lng != null) {
    const wards = await query('SELECT * FROM wards');
    const nearest = findNearestWard(lat, lng, wards);
    if (nearest && nearest.distanceMeters <= 25000) {
      resolvedWardId = nearest.ward.id;
      wardMatchInfo = {
        wardId: nearest.ward.id,
        wardName: nearest.ward.name,
        distanceMeters: nearest.distanceMeters,
      };
    }
  }

  // Check ward-specific routing rule first, then category default
  let rule = null;
  if (resolvedWardId) {
    rule = await queryOne(
      'SELECT * FROM routing_rules WHERE category_id = ? AND ward_id = ? AND is_active = 1 LIMIT 1',
      [categoryId, resolvedWardId]
    );
  }
  if (!rule) {
    rule = await queryOne(
      'SELECT * FROM routing_rules WHERE category_id = ? AND ward_id IS NULL AND is_active = 1 LIMIT 1',
      [categoryId]
    );
  }

  let departmentId = rule?.department_id || null;
  if (!departmentId) {
    const cat = await queryOne('SELECT default_department_id FROM complaint_categories WHERE id = ?', [categoryId]);
    departmentId = cat?.default_department_id || null;
  }

  // Uncertain or 'other' category routes to manual review queue without auto-assigning officer
  const requiresManualRouting = !departmentId || categoryId === 'cat-other';

  let suggestedOfficer = null;
  if (departmentId && !requiresManualRouting) {
    suggestedOfficer = await queryOne(
      `SELECT o.* FROM officers o
       WHERE o.department_id = ? AND o.is_available = 1
       AND (? IS NULL OR o.ward_id IS NULL OR o.ward_id = ?)
       ORDER BY o.active_workload ASC
       LIMIT 1`,
      [departmentId, resolvedWardId, resolvedWardId]
    );
  }

  return {
    departmentId,
    wardId: resolvedWardId,
    wardMatchInfo,
    suggestedOfficerId: suggestedOfficer?.id || null,
    requiresManualRouting,
  };
}

