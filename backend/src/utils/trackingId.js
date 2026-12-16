import crypto from 'crypto';

export function generateTrackingId() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CC-${year}-${suffix}`;
}

