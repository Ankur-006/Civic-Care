import crypto from 'crypto';
import { env } from '../config/env.js';

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(bufferOrString) {
  return crypto.createHash('sha256').update(bufferOrString).digest('hex');
}

/**
 * Generates an HMAC-signed expiration token for protected local storage downloads.
 */
export function signFilePath(storagePath, expiresInSeconds = 900) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = `${storagePath}:${exp}`;
  const sig = crypto
    .createHmac('sha256', env.signedUrlSecret)
    .update(payload)
    .digest('hex');
  return { exp, sig };
}

export function verifySignedFilePath(storagePath, exp, sig) {
  if (!storagePath || !exp || !sig) return false;
  if (Math.floor(Date.now() / 1000) > Number(exp)) return false;
  const payload = `${storagePath}:${exp}`;
  const expected = crypto
    .createHmac('sha256', env.signedUrlSecret)
    .update(payload)
    .digest('hex');
  const sigBuf = Buffer.from(String(sig));
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Simple XSS string sanitizer for plain text fields.
 */
export function sanitizeText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim();
}

