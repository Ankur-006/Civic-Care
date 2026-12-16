import { Router } from 'express';
import authRoutes from './authRoutes.js';
import complaintRoutes from './complaintRoutes.js';
import officerRoutes from './officerRoutes.js';
import adminRoutes from './adminRoutes.js';
import aiRoutes from './aiRoutes.js';
import publicRoutes from './publicRoutes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'CivicCare API',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/complaints', complaintRoutes);
router.use('/officer', officerRoutes);
router.use('/admin', adminRoutes);
router.use('/ai', aiRoutes);
router.use('/', publicRoutes);

export default router;

