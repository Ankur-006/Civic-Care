import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  phone: z.string().max(20).optional().nullable(),
  wardId: z.string().max(64).optional().nullable(),
  preferredLanguage: z.enum(['en', 'hi', 'bn']).optional().default('en'),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const oauthGoogleSchema = z.object({
  accessToken: z.string().min(10).optional(),
  email: z.string().email().optional(),
  fullName: z.string().min(2).max(120).optional(),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().max(20).optional().nullable(),
  wardId: z.string().max(64).optional().nullable(),
  preferredLanguage: z.enum(['en', 'hi', 'bn']).optional(),
  notificationPreferences: z
    .object({
      in_app: z.boolean().optional(),
      email: z.boolean().optional(),
      push: z.boolean().optional(),
      nearby_alerts: z.boolean().optional(),
    })
    .optional(),
  accessibilityPreferences: z
    .object({
      high_contrast: z.boolean().optional(),
      text_scale: z.enum(['sm', 'md', 'lg', 'xl']).optional(),
      low_bandwidth: z.boolean().optional(),
    })
    .optional(),
});

export const passwordRecoverySchema = z.object({
  email: z.string().email(),
});

export const passwordResetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).max(128),
});

export const createComplaintSchema = z.object({
  idempotencyKey: z.string().max(120).optional(),
  title: z.string().min(5).max(200),
  description: z.string().min(10).max(4000),
  categoryId: z.string().min(2).max(64),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  isDraft: z.boolean().optional().default(false),
  isAnonymous: z.boolean().optional().default(false),
  deviceLat: z.coerce.number().min(-90).max(90).optional().nullable(),
  deviceLng: z.coerce.number().min(-180).max(180).optional().nullable(),
  deviceAccuracyM: z.coerce.number().min(0).max(50000).optional().nullable(),
  address: z.string().max(400).optional().nullable(),
  landmark: z.string().max(200).optional().nullable(),
  wardId: z.string().max(64).optional().nullable(),
  affectedCitizensEstimate: z.coerce.number().int().min(1).max(100000).optional().default(1),
  reportedAt: z.string().optional(),
});

export const updateComplaintStatusSchema = z.object({
  status: z.enum([
    'under_review',
    'acknowledged',
    'assigned',
    'in_progress',
    'awaiting_info',
    'resolved',
    'citizen_verified',
    'closed',
    'rejected',
    'reopened',
    'escalated',
  ]),
  remarks: z.string().max(1000).optional().default(''),
  rejectionReason: z.string().max(500).optional(),
  expectedVersion: z.coerce.number().int().optional(),
});

export const assignComplaintSchema = z.object({
  departmentId: z.string().min(2).max(64),
  officerId: z.string().max(64).optional().nullable(),
  notes: z.string().max(500).optional(),
});

export const feedbackSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().max(1000).optional().default(''),
  verifiedResolved: z.boolean().default(true),
});

export const commentSchema = z.object({
  body: z.string().min(2).max(1000),
});

export const duplicateCheckSchema = z.object({
  title: z.string().max(200).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  categoryId: z.string().max(64).optional().nullable(),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  imageHash: z.string().max(128).optional().nullable(),
});

export const chatbotQuerySchema = z.object({
  message: z.string().min(1).max(1000),
  language: z.enum(['en', 'hi', 'bn']).optional().default('en'),
  trackingId: z.string().max(40).optional().nullable(),
});

export const slaRuleSchema = z.object({
  categoryId: z.string().min(2).max(64),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  targetHours: z.coerce.number().int().min(1).max(720),
  warningThresholdPct: z.coerce.number().int().min(10).max(99).optional().default(75),
});

