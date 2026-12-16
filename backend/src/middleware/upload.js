import multer from 'multer';
import { BadRequestError } from '../utils/errors.js';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_MEDIA_MIME = new Set([
  ...ALLOWED_IMAGE_MIME,
  'video/mp4',
  'video/webm',
  'audio/webm',
  'audio/mpeg',
]);

export const uploadEvidence = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15MB per file
    files: 6,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MEDIA_MIME.has(file.mimetype)) {
      return cb(new BadRequestError(`Unsupported file type: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

export const uploadImageOnly = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      return cb(new BadRequestError(`Only JPEG, PNG or WebP images are allowed. Received: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

