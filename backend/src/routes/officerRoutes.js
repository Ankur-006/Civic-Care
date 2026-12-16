import { Router } from 'express';
import { getOfficerDashboard, acceptAssignment } from '../controllers/officerController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/rbac.js';

const router = Router();

router.use(authenticate, requireRole('municipal_officer', 'department_admin', 'super_admin'));
router.get('/dashboard', getOfficerDashboard);
router.post('/complaints/:id/accept', acceptAssignment);

export default router;

