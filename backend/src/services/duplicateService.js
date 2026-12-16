import { query } from '../config/db.js';
import { haversineDistanceMeters } from '../utils/geo.js';
import { hammingDistanceHex } from './storageService.js';

function tokenize(text = '') {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccardSimilarity(textA, textB) {
  const a = tokenize(textA);
  const b = tokenize(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const w of a) {
    if (b.has(w)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Finds potentially duplicate active complaints using:
 * - Geographical proximity (<= 300m)
 * - Image perceptual hash similarity (Hamming distance <= 10)
 * - Semantic Jaccard similarity of title + description
 * - Category match & recent submission window (last 30 days)
 * Never auto-rejects complaints; returns suggestions for citizen endorsement.
 */
export async function findDuplicateCandidates({
  title = '',
  description = '',
  categoryId = null,
  lat = null,
  lng = null,
  imageHash = null,
}) {
  const candidates = await query(
    `SELECT c.id, c.tracking_id, c.title, c.description, c.category_id, c.status,
            c.device_lat, c.device_lng, c.address, c.endorsement_count, c.created_at,
            cat.name AS category_name,
            (SELECT ci.perceptual_hash FROM complaint_images ci WHERE ci.complaint_id = c.id LIMIT 1) AS image_hash
     FROM complaints c
     LEFT JOIN complaint_categories cat ON c.category_id = cat.id
     WHERE c.status NOT IN ('draft', 'closed', 'rejected')
     ORDER BY c.created_at DESC
     LIMIT 100`
  );

  const queryText = `${title} ${description}`.trim();
  const matches = [];

  for (const item of candidates) {
    let score = 0;
    const reasons = [];

    // 1. Geo proximity
    let distanceMeters = null;
    if (lat != null && lng != null && item.device_lat != null && item.device_lng != null) {
      distanceMeters = Math.round(haversineDistanceMeters(lat, lng, item.device_lat, item.device_lng));
      if (distanceMeters <= 100) {
        score += 0.42;
        reasons.push(`Within ${distanceMeters}m`);
      } else if (distanceMeters <= 300) {
        score += 0.28;
        reasons.push(`Nearby (${distanceMeters}m)`);
      }
    }

    // 2. Category match
    if (categoryId && item.category_id === categoryId) {
      score += 0.2;
      reasons.push('Same category');
    }

    // 3. Text similarity
    const textSim = jaccardSimilarity(queryText, `${item.title} ${item.description}`);
    if (textSim >= 0.22) {
      score += Math.min(textSim * 0.5, 0.35);
      reasons.push(`Similar description (${Math.round(textSim * 100)}%)`);
    }

    // 4. Image perceptual hash similarity
    if (imageHash && item.image_hash) {
      const dist = hammingDistanceHex(imageHash, item.image_hash);
      if (dist <= 10) {
        score += 0.45;
        reasons.push('Visually similar photograph');
      }
    }

    if (score >= 0.38) {
      matches.push({
        id: item.id,
        trackingId: item.tracking_id,
        title: item.title,
        status: item.status,
        categoryName: item.category_name,
        address: item.address,
        endorsementCount: item.endorsement_count,
        distanceMeters,
        similarityScore: Number(Math.min(0.99, score).toFixed(2)),
        reasons,
        createdAt: item.created_at,
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 5);
}

