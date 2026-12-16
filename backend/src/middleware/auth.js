import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { queryOne } from '../config/db.js';
import { supabaseAdmin } from '../config/supabase.js';
import { UnauthorizedError } from '../utils/errors.js';

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[env.sessionCookieName]) {
    return req.cookies[env.sessionCookieName];
  }
  return null;
}

async function resolveUserFromToken(token) {
  let profile = null;

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    if (decoded && decoded.sub) {
      profile = await queryOne(
        'SELECT * FROM profiles WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
        [decoded.sub]
      );
    }
  } catch {
    // Fallback to Supabase Auth token verification if configured
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) {
        profile = await queryOne(
          'SELECT * FROM profiles WHERE (auth_user_id = ? OR email = ?) AND is_active = 1 AND deleted_at IS NULL',
          [data.user.id, data.user.email]
        );
      }
    }
  }

  if (!profile) return null;

  let officer = null;
  if (profile.role === 'municipal_officer' || profile.role === 'department_admin') {
    officer = await queryOne('SELECT * FROM officers WHERE profile_id = ?', [profile.id]);
  }

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    wardId: profile.ward_id,
    preferredLanguage: profile.preferred_language,
    emailVerified: Boolean(profile.email_verified),
    rewardCoins: profile.reward_coins,
    contributionLevel: profile.contribution_level,
    officer: officer
      ? {
          id: officer.id,
          departmentId: officer.department_id,
          jurisdictionId: officer.jurisdiction_id,
          wardId: officer.ward_id,
          employeeCode: officer.employee_code,
          designation: officer.designation,
        }
      : null,
  };
}

export async function authenticate(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication token is required');
    }
    const user = await resolveUserFromToken(token);
    if (!user) {
      throw new UnauthorizedError('Invalid or expired session');
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      req.user = await resolveUserFromToken(token);
    }
    next();
  } catch {
    next();
  }
}

