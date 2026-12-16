import { v4 as uuidv4 } from 'uuid';
import { execute, query, queryOne } from '../config/db.js';
import { NotFoundError } from '../utils/errors.js';
import { sanitizeText } from '../utils/crypto.js';

export async function addComment(req, res, next) {
  try {
    const { id } = req.params;
    const { body } = req.validatedBody;
    const complaint = await queryOne("SELECT id FROM complaints WHERE id = ? AND status <> 'draft'", [id]);
    if (!complaint) throw new NotFoundError('Complaint not found');

    const commentId = uuidv4();
    const isOfficial = ['municipal_officer', 'department_admin', 'super_admin'].includes(req.user.role);
    await execute(
      'INSERT INTO complaint_comments (id, complaint_id, user_id, body, is_official) VALUES (?, ?, ?, ?, ?)',
      [commentId, id, req.user.id, sanitizeText(body), isOfficial ? 1 : 0]
    );
    const created = await queryOne(
      `SELECT cm.*, p.full_name AS author_name, p.role AS author_role
       FROM complaint_comments cm JOIN profiles p ON cm.user_id = p.id WHERE cm.id = ?`,
      [commentId]
    );
    res.status(201).json({ success: true, comment: created });
  } catch (err) {
    next(err);
  }
}

export async function flagComment(req, res, next) {
  try {
    const { commentId } = req.params;
    await execute(
      'UPDATE complaint_comments SET is_flagged = 1, flag_reason = ? WHERE id = ?',
      [sanitizeText(req.body?.reason || 'Reported by community member'), commentId]
    );
    res.json({ success: true, message: 'Comment flagged for moderator review' });
  } catch (err) {
    next(err);
  }
}

export async function getCommunityHub(req, res, next) {
  try {
    const surveys = await query('SELECT * FROM surveys WHERE is_active = 1 ORDER BY created_at DESC');
    const announcements = await query(
      `SELECT a.*, d.name AS department_name
       FROM announcements a LEFT JOIN departments d ON a.department_id = d.id
       ORDER BY a.created_at DESC LIMIT 10`
    );
    const campaigns = await query(
      `SELECT c.*, w.name AS ward_name
       FROM campaigns c LEFT JOIN wards w ON c.ward_id = w.id
       ORDER BY c.event_date ASC LIMIT 10`
    );

    const formattedSurveys = await Promise.all(
      surveys.map(async (s) => {
        const counts = await query(
          'SELECT selected_option, COUNT(*) AS votes FROM survey_responses WHERE survey_id = ? GROUP BY selected_option',
          [s.id]
        );
        return {
          ...s,
          options: JSON.parse(s.options || '[]'),
          votes: counts,
          isDemo: Boolean(s.is_demo),
        };
      })
    );

    res.json({
      success: true,
      surveys: formattedSurveys,
      announcements,
      campaigns,
    });
  } catch (err) {
    next(err);
  }
}

export async function voteSurvey(req, res, next) {
  try {
    const { surveyId } = req.params;
    const { selectedOption } = req.body;
    await execute(
      `INSERT INTO survey_responses (id, survey_id, user_id, selected_option)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(survey_id, user_id) DO UPDATE SET selected_option = excluded.selected_option`,
      [uuidv4(), surveyId, req.user.id, sanitizeText(selectedOption)]
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function joinCampaign(req, res, next) {
  try {
    const { campaignId } = req.params;
    const existing = await queryOne(
      'SELECT campaign_id FROM campaign_participants WHERE campaign_id = ? AND user_id = ?',
      [campaignId, req.user.id]
    );
    if (!existing) {
      await execute(
        'INSERT INTO campaign_participants (campaign_id, user_id) VALUES (?, ?)',
        [campaignId, req.user.id]
      );
      await execute(
        'UPDATE campaigns SET participants_count = participants_count + 1 WHERE id = ?',
        [campaignId]
      );
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboardAndRewards(req, res, next) {
  try {
    const leaderboard = await query(
      `SELECT p.id, p.full_name, p.reward_coins, p.contribution_level, p.is_demo, w.name AS ward_name
       FROM profiles p
       LEFT JOIN wards w ON p.ward_id = w.id
       WHERE p.role = 'citizen' AND p.is_active = 1 AND p.deleted_at IS NULL
       ORDER BY p.reward_coins DESC
       LIMIT 20`
    );

    let myRewards = null;
    if (req.user) {
      const transactions = await query(
        'SELECT * FROM reward_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
        [req.user.id]
      );
      const earned = await query(
        `SELECT a.*, ua.earned_at
         FROM user_achievements ua
         JOIN achievements a ON ua.achievement_id = a.id
         WHERE ua.user_id = ?`,
        [req.user.id]
      );
      const allAchievements = await query('SELECT * FROM achievements ORDER BY points_threshold ASC');
      myRewards = {
        coins: req.user.rewardCoins,
        level: req.user.contributionLevel,
        transactions,
        earnedAchievements: earned,
        allAchievements,
      };
    }

    res.json({ success: true, leaderboard, myRewards });
  } catch (err) {
    next(err);
  }
}

