import { query } from '../config/db.js';
import { maskPublicCoordinates, haversineDistanceMeters } from '../utils/geo.js';
import { getPlatformOverviewStats } from '../services/analyticsService.js';

export async function getPublicMetadata(req, res, next) {
  try {
    const categories = await query('SELECT * FROM complaint_categories WHERE is_active = 1 ORDER BY name ASC');
    const departments = await query('SELECT * FROM departments WHERE is_active = 1 ORDER BY name ASC');
    const wards = await query('SELECT * FROM wards ORDER BY ward_number ASC');
    res.json({ success: true, categories, departments, wards });
  } catch (err) {
    next(err);
  }
}

export async function getMapComplaints(req, res, next) {
  try {
    const { categoryId, status, wardId, lat, lng, radiusMeters = 10000 } = req.query;
    const conditions = ["c.status <> 'draft'", 'c.device_lat IS NOT NULL', 'c.device_lng IS NOT NULL'];
    const params = [];

    if (categoryId) {
      conditions.push('c.category_id = ?');
      params.push(categoryId);
    }
    if (status) {
      conditions.push('c.status = ?');
      params.push(status);
    }
    if (wardId) {
      conditions.push('c.ward_id = ?');
      params.push(wardId);
    }

    const rows = await query(
      `SELECT c.id, c.tracking_id, c.title, c.status, c.severity, c.priority_level, c.priority_score,
              c.device_lat, c.device_lng, c.address, c.endorsement_count, c.is_anonymous, c.is_demo, c.reported_at,
              cat.name AS category_name, cat.id AS category_id, d.name AS department_name, w.name AS ward_name
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN wards w ON c.ward_id = w.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY c.priority_score DESC
       LIMIT 200`,
      params
    );

    let markers = rows.map((r) => {
      const masked = maskPublicCoordinates(r.device_lat, r.device_lng, Boolean(r.is_anonymous));
      return {
        id: r.id,
        trackingId: r.tracking_id,
        title: r.title,
        status: r.status,
        severity: r.severity,
        priorityLevel: r.priority_level,
        priorityScore: r.priority_score,
        lat: masked.lat,
        lng: masked.lng,
        address: r.is_anonymous ? 'Ward-level masked location' : r.address,
        endorsementCount: r.endorsement_count,
        categoryName: r.category_name,
        categoryId: r.category_id,
        departmentName: r.department_name,
        wardName: r.ward_name,
        isDemo: Boolean(r.is_demo),
        reportedAt: r.reported_at,
      };
    });

    if (lat != null && lng != null) {
      markers = markers.filter(
        (m) => haversineDistanceMeters(Number(lat), Number(lng), m.lat, m.lng) <= Number(radiusMeters)
      );
    }

    res.json({ success: true, markers });
  } catch (err) {
    next(err);
  }
}

export async function getPublicOverview(req, res, next) {
  try {
    const stats = await getPlatformOverviewStats();
    const recentResolved = await query(
      `SELECT c.id, c.tracking_id, c.title, c.address, c.resolved_at, c.is_demo,
              cat.name AS category_name, d.name AS department_name,
              fb.rating, fb.comment AS citizen_feedback
       FROM complaints c
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN complaint_feedback fb ON c.id = fb.complaint_id
       WHERE c.status IN ('resolved', 'citizen_verified', 'closed')
       ORDER BY c.resolved_at DESC
       LIMIT 6`
    );

    res.json({
      success: true,
      stats: stats.verifiedMetrics,
      departmentPerformance: stats.departmentPerformance,
      recentResolved,
    });
  } catch (err) {
    next(err);
  }
}

