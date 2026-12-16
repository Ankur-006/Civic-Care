import { Router } from 'express';
import {
  analyzeImageEndpoint,
  checkDuplicatesEndpoint,
  chatbotEndpoint,
  predictiveAnalyticsEndpoint,
} from '../controllers/aiController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { uploadImageOnly } from '../middleware/upload.js';
import { validateBody } from '../middleware/validate.js';
import { duplicateCheckSchema, chatbotQuerySchema } from '../validators/schemas.js';

const router = Router();

router.post('/analyze-image', authenticate, uploadImageOnly.single('image'), analyzeImageEndpoint);
router.post('/check-duplicates', authenticate, validateBody(duplicateCheckSchema), checkDuplicatesEndpoint);
router.post('/chatbot', optionalAuth, validateBody(chatbotQuerySchema), chatbotEndpoint);
router.get('/predictive-analytics', optionalAuth, predictiveAnalyticsEndpoint);

export default router;

