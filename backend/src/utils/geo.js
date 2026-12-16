const EARTH_RADIUS_KM = 6371;

export function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Computes Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineDistanceMeters(lat1, lng1, lat2, lng2) {
  if (
    lat1 == null || lng1 == null || lat2 == null || lng2 == null ||
    Number.isNaN(Number(lat1)) || Number.isNaN(Number(lng1)) ||
    Number.isNaN(Number(lat2)) || Number.isNaN(Number(lng2))
  ) {
    return Infinity;
  }
  const dLat = toRadians(Number(lat2) - Number(lat1));
  const dLng = toRadians(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(Number(lat1))) *
      Math.cos(toRadians(Number(lat2))) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * 1000 * c;
}

/**
 * Finds the nearest municipal ward center to the given coordinates.
 */
export function findNearestWard(lat, lng, wards) {
  if (lat == null || lng == null || !Array.isArray(wards) || wards.length === 0) {
    return null;
  }
  let best = null;
  let bestDist = Infinity;
  for (const w of wards) {
    const d = haversineDistanceMeters(lat, lng, w.center_lat, w.center_lng);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best ? { ward: best, distanceMeters: Math.round(bestDist) } : null;
}

/**
 * Truncates/rounds coordinates slightly (~110m) for public map display of anonymous reports
 * so citizens' precise home locations are never exposed publicly.
 */
export function maskPublicCoordinates(lat, lng, isAnonymous = false) {
  if (lat == null || lng == null) return { lat: null, lng: null };
  const precision = isAnonymous ? 3 : 4;
  return {
    lat: Number(Number(lat).toFixed(precision)),
    lng: Number(Number(lng).toFixed(precision)),
  };
}

