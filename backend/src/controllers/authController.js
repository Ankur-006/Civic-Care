import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { execute, queryOne } from '../config/db.js';
import { supabaseAdmin } from '../config/supabase.js';
import { generateToken, sanitizeText } from '../utils/crypto.js';
import { BadRequestError, ConflictError, UnauthorizedError } from '../utils/errors.js';
import { sendEmail } from '../services/emailService.js';
import { recordAuditLog } from '../services/auditService.js';

function signSessionToken(profile) {
  return jwt.sign(
    {
      sub: profile.id,
      email: profile.email,
      role: profile.role,
    },
    env.jwtSecret,
    { expiresIn: '7d' }
  );
}

function setSessionCookie(res, token) {
  res.cookie(env.sessionCookieName, token, {
    httpOnly: true,
    sameSite: env.isProd ? 'none' : 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function formatProfileResponse(profile, officer = null) {
  let notifPrefs = {};
  let accPrefs = {};
  try { notifPrefs = JSON.parse(profile.notification_preferences || '{}'); } catch {}
  try { accPrefs = JSON.parse(profile.accessibility_preferences || '{}'); } catch {}

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    role: profile.role,
    wardId: profile.ward_id,
    preferredLanguage: profile.preferred_language,
    emailVerified: Boolean(profile.email_verified),
    rewardCoins: profile.reward_coins,
    contributionLevel: profile.contribution_level,
    notificationPreferences: notifPrefs,
    accessibilityPreferences: accPrefs,
    isDemo: Boolean(profile.is_demo),
    officer: officer
      ? {
          id: officer.id,
          departmentId: officer.department_id,
          wardId: officer.ward_id,
          employeeCode: officer.employee_code,
          designation: officer.designation,
        }
      : null,
  };
}

export async function register(req, res, next) {
  try {
    const { email, password, fullName, phone, wardId, preferredLanguage } = req.validatedBody;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await queryOne('SELECT id FROM profiles WHERE email = ?', [normalizedEmail]);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);
    const verifyToken = generateToken(24);
    // Security: Never trust client-submitted roles; all public registrations create 'citizen'
    const roleRow = await queryOne("SELECT id FROM roles WHERE name = 'citizen'");

    await execute(
      `INSERT INTO profiles
       (id, email, password_hash, full_name, phone, role, role_id, ward_id, preferred_language, email_verified, email_verification_token)
       VALUES (?, ?, ?, ?, ?, 'citizen', ?, ?, ?, 0, ?)`,
      [
        id,
        normalizedEmail,
        passwordHash,
        sanitizeText(fullName),
        phone || null,
        roleRow?.id || null,
        wardId || null,
        preferredLanguage || 'en',
        verifyToken,
      ]
    );

    const profile = await queryOne('SELECT * FROM profiles WHERE id = ?', [id]);
    const token = signSessionToken(profile);
    setSessionCookie(res, token);

    await sendEmail({
      to: normalizedEmail,
      subject: 'Verify your CivicCare email',
      text: `Welcome to CivicCare! Verify your account using token: ${verifyToken}`,
    });

    await recordAuditLog({
      actorId: id,
      actorRole: 'citizen',
      action: 'USER_REGISTERED',
      resourceType: 'profile',
      resourceId: id,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      token,
      verificationTokenDevPreview: env.isProd ? undefined : verifyToken,
      user: formatProfileResponse(profile),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const normalizedEmail = email.toLowerCase().trim();

    const profile = await queryOne(
      'SELECT * FROM profiles WHERE email = ? AND is_active = 1 AND deleted_at IS NULL',
      [normalizedEmail]
    );
    if (!profile || !profile.password_hash) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const match = await bcrypt.compare(password, profile.password_hash);
    if (!match) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const officer =
      profile.role === 'municipal_officer' || profile.role === 'department_admin'
        ? await queryOne('SELECT * FROM officers WHERE profile_id = ?', [profile.id])
        : null;

    const token = signSessionToken(profile);
    setSessionCookie(res, token);

    await recordAuditLog({
      actorId: profile.id,
      actorRole: profile.role,
      action: 'USER_LOGIN',
      resourceType: 'profile',
      resourceId: profile.id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      token,
      user: formatProfileResponse(profile, officer),
    });
  } catch (err) {
    next(err);
  }
}

export async function googleOAuthCallback(req, res, next) {
  try {
    const { accessToken, email, fullName } = req.validatedBody;
    let verifiedEmail = null;
    let verifiedName = fullName || 'Google Citizen';
    let authUserId = null;

    if (supabaseAdmin && accessToken) {
      const { data, error } = await supabaseAdmin.auth.getUser(accessToken);
      if (error || !data?.user?.email) {
        throw new UnauthorizedError('Invalid Google OAuth token');
      }
      verifiedEmail = data.user.email.toLowerCase();
      verifiedName = data.user.user_metadata?.full_name || verifiedName;
      authUserId = data.user.id;
    } else if (!env.isProd && email) {
      // Dev-only Google OAuth simulation when Supabase is not connected
      verifiedEmail = email.toLowerCase().trim();
    } else {
      throw new BadRequestError('Google OAuth requires Supabase configuration or dev credentials');
    }

    let profile = await queryOne('SELECT * FROM profiles WHERE email = ?', [verifiedEmail]);
    if (!profile) {
      const id = uuidv4();
      const roleRow = await queryOne("SELECT id FROM roles WHERE name = 'citizen'");
      await execute(
        `INSERT INTO profiles (id, auth_user_id, email, full_name, role, role_id, email_verified)
         VALUES (?, ?, ?, ?, 'citizen', ?, 1)`,
        [id, authUserId, verifiedEmail, sanitizeText(verifiedName), roleRow?.id || null]
      );
      profile = await queryOne('SELECT * FROM profiles WHERE id = ?', [id]);
    }

    const token = signSessionToken(profile);
    setSessionCookie(res, token);

    res.json({
      success: true,
      token,
      user: formatProfileResponse(profile),
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(req, res, next) {
  try {
    const token = req.body?.token || req.query?.token;
    if (!token) throw new BadRequestError('Verification token is required');

    const profile = await queryOne('SELECT id FROM profiles WHERE email_verification_token = ?', [token]);
    if (!profile) throw new BadRequestError('Invalid or expired verification token');

    await execute(
      "UPDATE profiles SET email_verified = 1, email_verification_token = NULL, updated_at = datetime('now') WHERE id = ?",
      [profile.id]
    );
    res.json({ success: true, message: 'Email verified successfully' });
  } catch (err) {
    next(err);
  }
}

export async function requestPasswordRecovery(req, res, next) {
  try {
    const { email } = req.validatedBody;
    const profile = await queryOne('SELECT id, email FROM profiles WHERE email = ?', [email.toLowerCase().trim()]);
    let devToken = null;
    if (profile) {
      const token = generateToken(24);
      const expires = new Date(Date.now() + 3600 * 1000).toISOString();
      await execute(
        'UPDATE profiles SET password_reset_token = ?, password_reset_expires_at = ? WHERE id = ?',
        [token, expires, profile.id]
      );
      await sendEmail({
        to: profile.email,
        subject: 'CivicCare Password Recovery',
        text: `Use this reset token within 1 hour: ${token}`,
      });
      devToken = env.isProd ? undefined : token;
    }
    res.json({
      success: true,
      message: 'If the email is registered, a recovery link has been sent.',
      resetTokenDevPreview: devToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, newPassword } = req.validatedBody;
    const profile = await queryOne(
      'SELECT id, password_reset_expires_at FROM profiles WHERE password_reset_token = ?',
      [token]
    );
    if (!profile || new Date(profile.password_reset_expires_at) < new Date()) {
      throw new BadRequestError('Invalid or expired reset token');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await execute(
      "UPDATE profiles SET password_hash = ?, password_reset_token = NULL, password_reset_expires_at = NULL, updated_at = datetime('now') WHERE id = ?",
      [passwordHash, profile.id]
    );
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const profile = await queryOne('SELECT * FROM profiles WHERE id = ?', [req.user.id]);
    const officer = req.user.officer
      ? await queryOne('SELECT * FROM officers WHERE profile_id = ?', [req.user.id])
      : null;
    res.json({ success: true, user: formatProfileResponse(profile, officer) });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const data = req.validatedBody;
    const current = await queryOne('SELECT * FROM profiles WHERE id = ?', [req.user.id]);

    const notifPrefs = data.notificationPreferences
      ? JSON.stringify({ ...JSON.parse(current.notification_preferences || '{}'), ...data.notificationPreferences })
      : current.notification_preferences;

    const accPrefs = data.accessibilityPreferences
      ? JSON.stringify({ ...JSON.parse(current.accessibility_preferences || '{}'), ...data.accessibilityPreferences })
      : current.accessibility_preferences;

    await execute(
      `UPDATE profiles
       SET full_name = ?, phone = ?, ward_id = ?, preferred_language = ?,
           notification_preferences = ?, accessibility_preferences = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        data.fullName ? sanitizeText(data.fullName) : current.full_name,
        data.phone !== undefined ? data.phone : current.phone,
        data.wardId !== undefined ? data.wardId : current.ward_id,
        data.preferredLanguage || current.preferred_language,
        notifPrefs,
        accPrefs,
        req.user.id,
      ]
    );

    const updated = await queryOne('SELECT * FROM profiles WHERE id = ?', [req.user.id]);
    res.json({ success: true, user: formatProfileResponse(updated) });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    await execute(
      "UPDATE profiles SET is_active = 0, deleted_at = datetime('now'), full_name = 'Deleted User', phone = NULL WHERE id = ?",
      [req.user.id]
    );
    res.clearCookie(env.sessionCookieName);
    await recordAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'USER_ACCOUNT_DELETED',
      resourceType: 'profile',
      resourceId: req.user.id,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Account deactivated and personal identifiers anonymized.' });
  } catch (err) {
    next(err);
  }
}

export function logout(req, res) {
  res.clearCookie(env.sessionCookieName);
  res.json({ success: true });
}

