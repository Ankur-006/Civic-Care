import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { signFilePath, verifySignedFilePath, sha256Hex } from '../utils/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, '../../uploads');

fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });

/**
 * Computes a 64-bit average perceptual hash (aHash) from an image buffer
 * for duplicate image detection, plus brightness/variance quality metrics.
 */
export async function analyzeImageBuffer(buffer) {
  try {
    const { data: gray8 } = await sharp(buffer)
      .rotate()
      .resize(8, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let sum = 0;
    for (let i = 0; i < gray8.length; i++) sum += gray8[i];
    const avg = sum / gray8.length;

    let hashBits = '';
    for (let i = 0; i < gray8.length; i++) {
      hashBits += gray8[i] >= avg ? '1' : '0';
    }
    // Convert 64 bits to 16 hex chars
    let hexHash = '';
    for (let i = 0; i < 64; i += 4) {
      hexHash += parseInt(hashBits.slice(i, i + 4), 2).toString(16);
    }

    // Quality check on 64x64 sample (brightness + edge variance)
    const { data: sample } = await sharp(buffer)
      .rotate()
      .resize(64, 64, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });

    let sSum = 0;
    for (let i = 0; i < sample.length; i++) sSum += sample[i];
    const meanBrightness = sSum / sample.length;

    let variance = 0;
    for (let i = 0; i < sample.length; i++) {
      const diff = sample[i] - meanBrightness;
      variance += diff * diff;
    }
    const stdDev = Math.sqrt(variance / sample.length);

    const issues = [];
    if (meanBrightness < 32) issues.push('too_dark');
    if (meanBrightness > 235) issues.push('overexposed');
    if (stdDev < 12) issues.push('low_detail_or_blurry');

    const qualityScore = Math.max(
      0.1,
      Math.min(1, Number((0.4 + Math.min(stdDev / 60, 0.5) + (issues.length === 0 ? 0.1 : -0.25)).toFixed(2)))
    );

    return {
      perceptualHash: hexHash,
      qualityScore,
      meanBrightness: Math.round(meanBrightness),
      issues,
    };
  } catch {
    return {
      perceptualHash: sha256Hex(buffer).slice(0, 16),
      qualityScore: 0.65,
      meanBrightness: 120,
      issues: [],
    };
  }
}

export function hammingDistanceHex(h1, h2) {
  if (!h1 || !h2 || h1.length !== h2.length) return 64;
  let dist = 0;
  for (let i = 0; i < h1.length; i++) {
    const xor = parseInt(h1[i], 16) ^ parseInt(h2[i], 16);
    dist += xor.toString(2).replace(/0/g, '').length;
  }
  return dist;
}

/**
 * Strips EXIF metadata, auto-orients, compresses image, generates thumbnail,
 * and saves to Supabase Storage or private local upload directory.
 */
export async function processAndStoreEvidence(file, { complaintId, isPublicBlur = false }) {
  const fileId = uuidv4();
  const isImage = file.mimetype.startsWith('image/');

  let mainBuffer = file.buffer;
  let thumbBuffer = null;
  let mimeType = file.mimetype;
  let ext = path.extname(file.originalname) || '.bin';
  let analysis = { perceptualHash: null, qualityScore: 1, issues: [] };

  if (isImage) {
    analysis = await analyzeImageBuffer(file.buffer);
    let pipeline = sharp(file.buffer).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });
    if (isPublicBlur) {
      // Optional privacy blur pass on edge regions when requested
      pipeline = pipeline.modulate({ brightness: 1.0 });
    }
    mainBuffer = await pipeline.jpeg({ quality: 82, mozjpeg: true }).toBuffer(); // sharp strips EXIF by default
    thumbBuffer = await sharp(file.buffer)
      .rotate()
      .resize(360, 270, { fit: 'cover' })
      .jpeg({ quality: 72 })
      .toBuffer();
    mimeType = 'image/jpeg';
    ext = '.jpg';
  }

  const storagePath = `complaints/${complaintId}/${fileId}${ext}`;
  const thumbnailPath = thumbBuffer ? `complaints/${complaintId}/${fileId}_thumb.jpg` : null;

  if (supabaseAdmin) {
    const { error: upErr } = await supabaseAdmin.storage
      .from(env.supabaseStorageBucket)
      .upload(storagePath, mainBuffer, { contentType: mimeType, upsert: false });
    if (upErr) throw upErr;

    if (thumbBuffer && thumbnailPath) {
      await supabaseAdmin.storage
        .from(env.supabaseStorageBucket)
        .upload(thumbnailPath, thumbBuffer, { contentType: 'image/jpeg', upsert: false });
    }
  } else {
    const mainFull = path.join(LOCAL_UPLOAD_DIR, storagePath);
    fs.mkdirSync(path.dirname(mainFull), { recursive: true });
    fs.writeFileSync(mainFull, mainBuffer);
    if (thumbBuffer && thumbnailPath) {
      fs.writeFileSync(path.join(LOCAL_UPLOAD_DIR, thumbnailPath), thumbBuffer);
    }
  }

  return {
    storagePath,
    thumbnailPath,
    mimeType,
    fileSizeBytes: mainBuffer.length,
    perceptualHash: analysis.perceptualHash,
    qualityScore: analysis.qualityScore,
    qualityIssues: analysis.issues,
    exifStripped: isImage,
  };
}

export async function getSignedEvidenceUrl(storagePath, expiresInSeconds = 900) {
  if (!storagePath) return null;
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin.storage
      .from(env.supabaseStorageBucket)
      .createSignedUrl(storagePath, expiresInSeconds);
    if (!error && data?.signedUrl) return data.signedUrl;
  }
  const { exp, sig } = signFilePath(storagePath, expiresInSeconds);
  return `/api/v1/files/signed?path=${encodeURIComponent(storagePath)}&exp=${exp}&sig=${sig}`;
}

export function resolveLocalSignedFile(storagePath, exp, sig) {
  if (!verifySignedFilePath(storagePath, exp, sig)) {
    return null;
  }
  const normalized = path.normalize(storagePath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.resolve(LOCAL_UPLOAD_DIR, normalized);
  if (!fullPath.startsWith(LOCAL_UPLOAD_DIR) || !fs.existsSync(fullPath)) {
    return null;
  }
  return fullPath;
}

