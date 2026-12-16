import { env } from '../config/env.js';
import { query, queryOne } from '../config/db.js';
import { analyzeImageBuffer } from './storageService.js';

const KEYWORD_CATEGORY_MAP = [
  { keywords: ['pothole', 'road', 'asphalt', 'crack', 'crater', 'highway'], categoryId: 'cat-pothole', categoryName: 'Potholes and damaged roads', deptName: 'Public Works Department', severity: 'high', title: 'Damaged road / pothole hazard reported' },
  { keywords: ['garbage', 'trash', 'waste', 'bin', 'litter', 'dump'], categoryId: 'cat-garbage', categoryName: 'Garbage accumulation', deptName: 'Sanitation Department', severity: 'medium', title: 'Uncollected municipal garbage accumulation' },
  { keywords: ['streetlight', 'lamp', 'dark', 'bulb', 'pole', 'light'], categoryId: 'cat-streetlight', categoryName: 'Damaged streetlights', deptName: 'Electrical Department', severity: 'medium', title: 'Non-functional streetlight causing dark zone' },
  { keywords: ['water', 'pipe', 'leak', 'burst', 'tap', 'supply'], categoryId: 'cat-water', categoryName: 'Water leakage', deptName: 'Water Supply Department', severity: 'high', title: 'Municipal water supply pipeline leakage' },
  { keywords: ['drain', 'gutter', 'culvert', 'clog'], categoryId: 'cat-drainage', categoryName: 'Drainage blockage', deptName: 'Municipal Drainage Department', severity: 'high', title: 'Blocked stormwater drainage line' },
  { keywords: ['sewage', 'sewer', 'manhole', 'overflow', 'foul'], categoryId: 'cat-sewage', categoryName: 'Sewage problems', deptName: 'Municipal Drainage Department', severity: 'critical', title: 'Open sewage overflow hazard' },
  { keywords: ['dumping', 'debris', 'rubble', 'illegal'], categoryId: 'cat-dumping', categoryName: 'Illegal dumping', deptName: 'Sanitation Department', severity: 'medium', title: 'Illegal dumping of waste or construction debris' },
  { keywords: ['footpath', 'bench', 'railing', 'bridge', 'wall', 'toilet'], categoryId: 'cat-infra', categoryName: 'Public infrastructure damage', deptName: 'Public Works Department', severity: 'medium', title: 'Damaged public civic infrastructure' },
  { keywords: ['traffic', 'signal', 'red light', 'crossing', 'intersection'], categoryId: 'cat-traffic', categoryName: 'Traffic signal malfunction', deptName: 'Traffic & Parks Department', severity: 'critical', title: 'Traffic signal malfunction at junction' },
  { keywords: ['tree', 'branch', 'fallen', 'uprooted'], categoryId: 'cat-trees', categoryName: 'Fallen trees', deptName: 'Traffic & Parks Department', severity: 'high', title: 'Fallen tree obstructing public road' },
  { keywords: ['flood', 'waterlog', 'stagnant', 'puddle', 'rain'], categoryId: 'cat-waterlogging', categoryName: 'Waterlogging', deptName: 'Municipal Drainage Department', severity: 'high', title: 'Severe street waterlogging' },
  { keywords: ['sanitation', 'hygiene', 'mosquito', 'dirty'], categoryId: 'cat-sanitation', categoryName: 'Public sanitation issues', deptName: 'Sanitation Department', severity: 'medium', title: 'Public sanitation & hygiene hazard' },
];

function heuristicClassify(hintText = '', quality = { qualityScore: 0.8, issues: [] }) {
  const lower = (hintText || '').toLowerCase();
  for (const rule of KEYWORD_CATEGORY_MAP) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      return {
        provider: 'civiccare-local-heuristic',
        isRelevantCivicIssue: true,
        suggestedCategoryId: rule.categoryId,
        suggestedCategory: rule.categoryName,
        suggestedTitle: rule.title,
        suggestedDescription: `${rule.title}. Observed in the submitted evidence and flagged for ${rule.deptName} review.`,
        estimatedSeverity: rule.severity,
        recommendedDepartment: rule.deptName,
        confidenceScore: quality.issues.length ? 0.64 : 0.78,
        qualityIssues: quality.issues,
        qualityScore: quality.qualityScore,
        isExternalAi: false,
      };
    }
  }

  return {
    provider: 'civiccare-local-heuristic',
    isRelevantCivicIssue: quality.issues.length < 2,
    suggestedCategoryId: 'cat-pothole',
    suggestedCategory: 'Potholes and damaged roads',
    suggestedTitle: 'Civic infrastructure issue captured via live camera',
    suggestedDescription:
      'Photographic evidence captured by citizen. Please review and adjust category, severity, and exact location landmark before submitting.',
    estimatedSeverity: 'medium',
    recommendedDepartment: 'Public Works Department',
    confidenceScore: quality.issues.length ? 0.51 : 0.62,
    qualityIssues: quality.issues,
    qualityScore: quality.qualityScore,
    isExternalAi: false,
  };
}

/**
 * Analyzes an uploaded civic issue image via Gemini Vision API (if key configured)
 * or falls back cleanly to local image quality & heuristic classifier.
 */
export async function analyzeCivicImage({ buffer, mimeType = 'image/jpeg', hintText = '' }) {
  const quality = buffer ? await analyzeImageBuffer(buffer) : { qualityScore: 0.75, issues: [] };

  if (env.geminiApiKey && buffer && env.nodeEnv !== 'test') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const prompt = `You are a civic issue triage AI for an Indian municipal system (CivicCare).
Analyze this image and return ONLY strict JSON with keys:
{
  "isRelevantCivicIssue": boolean,
  "suggestedCategory": one of ["Potholes and damaged roads","Garbage accumulation","Damaged streetlights","Water leakage","Drainage blockage","Sewage problems","Illegal dumping","Public infrastructure damage","Traffic signal malfunction","Fallen trees","Waterlogging","Public sanitation issues","Other civic issues"],
  "suggestedTitle": string (concise 6-12 words),
  "suggestedDescription": string (1-2 factual sentences),
  "estimatedSeverity": "low"|"medium"|"high"|"critical",
  "recommendedDepartment": string,
  "confidenceScore": number (0 to 1),
  "qualityIssues": string[]
}
User hint (if any): ${hintText}`;

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent?key=${env.geminiApiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: buffer.toString('base64') } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (rawText) {
          const parsed = JSON.parse(rawText);
          const matchedCat = await queryOne(
            'SELECT id, name FROM complaint_categories WHERE lower(name) = lower(?) LIMIT 1',
            [parsed.suggestedCategory || '']
          );
          return {
            provider: `gemini:${env.geminiModel}`,
            isRelevantCivicIssue: parsed.isRelevantCivicIssue ?? true,
            suggestedCategoryId: matchedCat?.id || 'cat-other',
            suggestedCategory: matchedCat?.name || parsed.suggestedCategory || 'Other civic issues',
            suggestedTitle: parsed.suggestedTitle || 'Civic Issue Reported',
            suggestedDescription: parsed.suggestedDescription || '',
            estimatedSeverity: ['low', 'medium', 'high', 'critical'].includes(parsed.estimatedSeverity)
              ? parsed.estimatedSeverity
              : 'medium',
            recommendedDepartment: parsed.recommendedDepartment || 'Public Works Department',
            confidenceScore: Number(parsed.confidenceScore ?? 0.85),
            qualityIssues: Array.from(new Set([...(parsed.qualityIssues || []), ...quality.issues])),
            qualityScore: quality.qualityScore,
            perceptualHash: quality.perceptualHash,
            isExternalAi: true,
          };
        }
      }
    } catch {
      // Fallback cleanly to deterministic classifier
    } finally {
      clearTimeout(timer);
    }
  }

  const fallback = heuristicClassify(hintText, quality);
  return {
    ...fallback,
    perceptualHash: quality.perceptualHash,
  };
}

/**
 * Calculates complaint priority score (0-100) and level.
 * Critical priority ALWAYS sets requiresHumanReview = true.
 */
export function calculatePriorityScore({
  severity = 'medium',
  sensitiveInfraWeight = 1,
  affectedCitizens = 1,
  endorsements = 0,
  ageHours = 0,
  weatherContext = null,
}) {
  const baseBySeverity = { low: 22, medium: 46, high: 70, critical: 88 };
  let score = baseBySeverity[severity] ?? 46;

  score += Math.min(sensitiveInfraWeight * 3, 12);
  score += Math.min(Math.floor(Math.log10(Math.max(affectedCitizens, 1)) * 6), 10);
  score += Math.min(endorsements * 1.5, 12);
  score += Math.min(Math.floor(ageHours / 12), 8);
  if (weatherContext?.isSevereWeather) score += 6;

  const finalScore = Math.max(5, Math.min(100, Math.round(score)));
  let priorityLevel = 'low';
  if (finalScore >= 85 || severity === 'critical') priorityLevel = 'critical';
  else if (finalScore >= 65) priorityLevel = 'high';
  else if (finalScore >= 40) priorityLevel = 'medium';

  return {
    priorityScore: finalScore,
    priorityLevel,
    requiresHumanReview: priorityLevel === 'critical',
  };
}

/**
 * Grounded multilingual civic chatbot (English, Hindi, Bengali).
 * Queries ONLY real DB records authorized for the user; never fabricates statuses.
 */
export async function chatWithCivicAssistant({ message, language = 'en', trackingId = null, user = null }) {
  const cleanMsg = (message || '').trim();
  const trackMatch = trackingId || cleanMsg.match(/CC-\d{4}-[A-Z0-9]+/i)?.[0]?.toUpperCase();

  if (trackMatch) {
    const complaint = await queryOne(
      `SELECT c.id, c.tracking_id, c.title, c.status, c.severity, c.is_anonymous, c.citizen_id,
              c.estimated_resolution_at, d.name AS department_name, cat.name AS category_name
       FROM complaints c
       LEFT JOIN departments d ON c.department_id = d.id
       LEFT JOIN complaint_categories cat ON c.category_id = cat.id
       WHERE c.tracking_id = ?`,
      [trackMatch]
    );

    if (!complaint) {
      const notFoundReply = {
        en: `No complaint was found with tracking ID ${trackMatch}. Please verify the ID on the Track Complaint page.`,
        hi: `ट्रैकिंग आईडी ${trackMatch} के साथ कोई शिकायत नहीं मिली। कृपया ट्रैकिंग पेज पर आईडी की जांच करें।`,
        bn: `${trackMatch} ট্র্যাকিং আইডিতে কোনো অভিযোগ পাওয়া যায়নি। অনুগ্রহ করে ট্র্যাকিং পৃষ্ঠায় আইডি যাচাই করুন।`,
      };
      return { reply: notFoundReply[language] || notFoundReply.en, grounded: true, source: 'database' };
    }

    const isOwnerOrStaff =
      user && (user.id === complaint.citizen_id || ['municipal_officer', 'department_admin', 'super_admin'].includes(user.role));

    if (complaint.is_anonymous && !isOwnerOrStaff) {
      return {
        reply: 'This complaint is marked anonymous/private. Please sign in as the reporting citizen or authorized staff to view its details.',
        grounded: true,
        source: 'database-protected',
      };
    }

    const statusReply = {
      en: `Verified status for ${complaint.tracking_id} ("${complaint.title}"): Currently **${complaint.status.replace(/_/g, ' ').toUpperCase()}**, assigned to **${complaint.department_name || 'Triage Queue'}** (Severity: ${complaint.severity}).`,
      hi: `${complaint.tracking_id} की सत्यापित स्थिति: वर्तमान में **${complaint.status.replace(/_/g, ' ').toUpperCase()}**, विभाग: **${complaint.department_name || 'समीक्षा कतार'}**।`,
      bn: `${complaint.tracking_id}-এর যাচাইকৃত অবস্থা: বর্তমানে **${complaint.status.replace(/_/g, ' ').toUpperCase()}**, বিভাগ: **${complaint.department_name || 'পর্যালোচনা সারি'}**।`,
    };
    return {
      reply: statusReply[language] || statusReply.en,
      grounded: true,
      source: 'database',
      complaintSummary: {
        trackingId: complaint.tracking_id,
        status: complaint.status,
        department: complaint.department_name,
        category: complaint.category_name,
      },
    };
  }

  // Suggest category / department if user describes an issue
  const lower = cleanMsg.toLowerCase();
  const matchedRule = KEYWORD_CATEGORY_MAP.find((r) => r.keywords.some((k) => lower.includes(k)));
  if (matchedRule) {
    const catReplies = {
      en: `It sounds like **${matchedRule.categoryName}**, which is handled by the **${matchedRule.deptName}**. Use "Capture & Report" on the dashboard to take a geo-tagged photo and get an instant tracking ID.`,
      hi: `यह **${matchedRule.categoryName}** से संबंधित लगता है, जिसे **${matchedRule.deptName}** देखता है। कृपया डैशबोर्ड पर "Capture & Report" का उपयोग करके फोटो के साथ रिपोर्ट करें।`,
      bn: `এটি **${matchedRule.categoryName}** সংক্রান্ত সমস্যা বলে মনে হচ্ছে, যা **${matchedRule.deptName}** পরিচালনা করে। ড্যাশবোর্ডে "Capture & Report" ব্যবহার করে ছবি সহ রিপোর্ট করুন।`,
    };
    return {
      reply: catReplies[language] || catReplies.en,
      grounded: true,
      suggestedCategory: matchedRule.categoryName,
      suggestedDepartment: matchedRule.deptName,
    };
  }

  // General platform FAQ / help
  const categories = await query('SELECT name FROM complaint_categories WHERE is_active = 1 LIMIT 6');
  const catList = categories.map((c) => c.name).join(', ');
  const generalReplies = {
    en: `Hello! I'm the CivicCare Assistant. You can:\n• Ask for a complaint's real-time status by sharing its tracking ID (e.g., CC-2026-DEMO01)\n• Describe an issue (pothole, garbage, streetlight, water leak) for category & department guidance\n• Supported categories include: ${catList}.`,
    hi: `नमस्ते! मैं CivicCare सहायक हूँ। आप ट्रैकिंग आईडी (जैसे CC-2026-DEMO01) साझा करके शिकायत की स्थिति जान सकते हैं या अपनी समस्या का वर्णन करके सही विभाग की जानकारी पा सकते हैं।`,
    bn: `নমস্কার! আমি CivicCare সহকারী। আপনি ট্র্যাকিং আইডি (যেমন CC-2026-DEMO01) দিয়ে অভিযোগের অবস্থা জানতে পারেন অথবা সমস্যার বিবরণ দিয়ে সঠিক বিভাগ সম্পর্কে জানতে পারেন।`,
  };
  return { reply: generalReplies[language] || generalReplies.en, grounded: true };
}

