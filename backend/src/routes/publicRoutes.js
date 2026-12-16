import { Router } from 'express';
import { getPublicMetadata, getMapComplaints, getPublicOverview } from '../controllers/mapController.js';
import { getCommunityHub, voteSurvey, joinCampaign, getLeaderboardAndRewards } from '../controllers/communityController.js';
import { listNotifications, markNotificationRead, markAllRead } from '../controllers/notificationController.js';
import { resolveLocalSignedFile } from '../services/storageService.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';

const router = Router();

router.get('/public/metadata', getPublicMetadata);
router.get('/public/overview', getPublicOverview);
router.get('/map/complaints', getMapComplaints);

router.get('/community', getCommunityHub);
router.post('/community/surveys/:surveyId/vote', authenticate, voteSurvey);
router.post('/community/campaigns/:campaignId/join', authenticate, joinCampaign);
router.get('/gamification/leaderboard', optionalAuth, getLeaderboardAndRewards);

router.get('/notifications', authenticate, listNotifications);
router.patch('/notifications/:id/read', authenticate, markNotificationRead);
router.post('/notifications/read-all', authenticate, markAllRead);

router.get('/files/signed', (req, res) => {
  const { path: storagePath, exp, sig } = req.query;
  const fullPath = resolveLocalSignedFile(String(storagePath || ''), exp, sig);
  if (!fullPath) {
    return res.status(403).json({ success: false, message: 'Invalid or expired signed media URL' });
  }
  return res.sendFile(fullPath);
});

export default router;

