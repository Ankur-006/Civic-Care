import { Router } from 'express';
import {
  createComplaint,
  uploadComplaintMedia,
  listComplaints,
  getComplaintByIdOrTracking,
  updateComplaintStatus,
  endorseComplaint,
  submitFeedback,
  deleteDraftComplaint,
} from '../controllers/complaintController.js';
import { addComment, flagComment } from '../controllers/communityController.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadEvidence } from '../middleware/upload.js';
import {
  createComplaintSchema,
  updateComplaintStatusSchema,
  feedbackSchema,
  commentSchema,
} from '../validators/schemas.js';

const router = Router();

router.get('/', optionalAuth, listComplaints);
router.post('/', authenticate, validateBody(createComplaintSchema), createComplaint);
router.get('/:idOrTracking', optionalAuth, getComplaintByIdOrTracking);
router.patch('/:id/status', authenticate, validateBody(updateComplaintStatusSchema), updateComplaintStatus);
router.post('/:id/media', authenticate, uploadEvidence.array('files', 6), uploadComplaintMedia);
router.post('/:id/endorse', authenticate, endorseComplaint);
router.post('/:id/feedback', authenticate, validateBody(feedbackSchema), submitFeedback);
router.post('/:id/comments', authenticate, validateBody(commentSchema), addComment);
router.post('/comments/:commentId/flag', authenticate, flagComment);
router.delete('/:id', authenticate, deleteDraftComplaint);

export default router;

