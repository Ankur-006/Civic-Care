import { analyzeCivicImage, chatWithCivicAssistant } from '../services/aiService.js';
import { findDuplicateCandidates } from '../services/duplicateService.js';
import { getPredictiveAnalytics } from '../services/analyticsService.js';

export async function analyzeImageEndpoint(req, res, next) {
  try {
    const file = req.file;
    const hintText = req.body?.hintText || '';
    const analysis = await analyzeCivicImage({
      buffer: file?.buffer || null,
      mimeType: file?.mimetype || 'image/jpeg',
      hintText,
    });
    res.json({ success: true, analysis });
  } catch (err) {
    next(err);
  }
}

export async function checkDuplicatesEndpoint(req, res, next) {
  try {
    const candidates = await findDuplicateCandidates(req.validatedBody);
    res.json({
      success: true,
      hasPotentialDuplicates: candidates.length > 0,
      candidates,
    });
  } catch (err) {
    next(err);
  }
}

export async function chatbotEndpoint(req, res, next) {
  try {
    const { message, language, trackingId } = req.validatedBody;
    const response = await chatWithCivicAssistant({
      message,
      language,
      trackingId,
      user: req.user || null,
    });
    res.json({ success: true, ...response });
  } catch (err) {
    next(err);
  }
}

export async function predictiveAnalyticsEndpoint(req, res, next) {
  try {
    const predictions = await getPredictiveAnalytics();
    res.json({ success: true, ...predictions });
  } catch (err) {
    next(err);
  }
}

