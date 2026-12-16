import { query } from '../config/db.js';
import { haversineDistanceMeters } from '../utils/geo.js';
import { hammingDistanceHex } from './storageService.js';

/**
 * Evaluates evidence authenticity and reporting patterns without auto-rejecting.
 * Flags suspicious submissions for human administrative review.
 */
export async function evaluateEvidenceAuthenticity({
  citizenId,
  lat,
  lng,
  wardId,
  reportedAt,
  captureSource = 'camera',
  perceptualHash = null,
}) {
  const signals = [];

  if (captureSource === 'gallery') {
    signals.push('gallery_upload_unverified_capture_time');
  }

  // 1. Check timestamp skew (> 48h in future or > 14 days old for live camera)
  if (reportedAt) {
    const diffHours = (Date.now() - new Date(reportedAt).getTime()) / 3600000;
    if (diffHours < -1) {
      signals.push('future_device_timestamp');
    } else if (captureSource === 'camera' && diffHours > 72) {
      signals.push('stale_camera_timestamp');
    }
  }

  // 2. Check GPS consistency against ward center (if ward provided)
  if (wardId && lat != null && lng != null) {
    const wards = await query('SELECT center_lat, center_lng FROM wards WHERE id = ?', [wardId]);
    if (wards[0]) {
      const dist = haversineDistanceMeters(lat, lng, wards[0].center_lat, wards[0].center_lng);
      if (dist > 35000) {
        signals.push('gps_far_outside_ward_boundary');
      }
    }
  }

  // 3. Check burst rate from same citizen (more than 5 complaints in last hour)
  const recentByUser = await query(
    "SELECT id FROM complaints WHERE citizen_id = ? AND created_at >= datetime('now', '-1 hour')",
    [citizenId]
  );
  if (recentByUser.length >= 5) {
    signals.push('rapid_submission_burst');
  }

  // 4. Check exact/near-duplicate image hash across unrelated recent complaints
  if (perceptualHash) {
    const recentImages = await query(
      "SELECT perceptual_hash, complaint_id FROM complaint_images WHERE perceptual_hash IS NOT NULL ORDER BY created_at DESC LIMIT 50"
    );
    const hasMatch = recentImages.some(
      (img) => hammingDistanceHex(perceptualHash, img.perceptual_hash) <= 4
    );
    if (hasMatch) {
      signals.push('duplicate_image_hash_detected');
    }
  }

  const isSuspicious = signals.length >= 2 || signals.includes('rapid_submission_burst');
  return {
    isSuspicious,
    signals,
    requiresHumanReview: isSuspicious,
  };
}

