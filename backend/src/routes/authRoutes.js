import { Router } from 'express';
import {
  register,
  login,
  googleOAuthCallback,
  verifyEmail,
  requestPasswordRecovery,
  resetPassword,
  getMe,
  updateMe,
  deleteAccount,
  logout,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import {
  registerSchema,
  loginSchema,
  oauthGoogleSchema,
  updateProfileSchema,
  passwordRecoverySchema,
  passwordResetSchema,
} from '../validators/schemas.js';

const router = Router();

/**
 * @openapi
 * /auth/register:
 *   post:
 *     summary: Register a new citizen account
 *     tags: [Auth]
 */
router.post('/register', authLimiter, validateBody(registerSchema), register);
router.post('/login', authLimiter, validateBody(loginSchema), login);
router.post('/google', authLimiter, validateBody(oauthGoogleSchema), googleOAuthCallback);
router.post('/verify-email', verifyEmail);
router.post('/recover-password', authLimiter, validateBody(passwordRecoverySchema), requestPasswordRecovery);
router.post('/reset-password', authLimiter, validateBody(passwordResetSchema), resetPassword);
router.post('/logout', logout);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validateBody(updateProfileSchema), updateMe);
router.delete('/me', authenticate, deleteAccount);

export default router;

