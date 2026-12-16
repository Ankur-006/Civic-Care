import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { env } from '../config/env.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Input validation failed',
      errors: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message: err.message || 'File upload error',
    });
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';

  if (statusCode >= 500) {
    logger.error('Unhandled server error', {
      path: req.originalUrl,
      method: req.method,
      error: err.message,
      stack: env.isProd ? undefined : err.stack,
    });
  }

  return res.status(statusCode).json({
    success: false,
    code,
    message: err.isOperational ? err.message : 'An unexpected server error occurred',
    details: err.details || undefined,
  });
}

