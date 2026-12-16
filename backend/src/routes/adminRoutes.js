import { Router } from 'express';
import {
  getAdminOverview,
  assignComplaint,
  updateSlaRule,
  triggerEscalationCheck,
  moderateComment,
  listUsersAdmin,
  exportComplaintsCsv,
} from '../controllers/adminController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';
import { validateBody } from '../middleware/validate.js';
import { assignComplaintSchema, slaRuleSchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticate, requireRole('department_admin', 'super_admin'));
router.get('/overview', getAdminOverview);
router.post('/complaints/:id/assign', validateBody(assignComplaintSchema), assignComplaint);
router.put('/sla-rules', validateBody(slaRuleSchema), updateSlaRule);
router.post('/escalations/sweep', triggerEscalationCheck);
router.patch('/comments/:commentId/moderate', moderateComment);
router.get('/users', requireRole('super_admin'), listUsersAdmin);
router.get('/export/csv', exportComplaintsCsv);

export default router;

