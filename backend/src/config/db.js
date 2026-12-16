import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import pg from 'pg';
import { env } from './env.js';
import { logger } from './logger.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite');

let sqliteDb = null;
let pgPool = null;
let initialized = false;

const SQLITE_SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL CHECK (name IN ('citizen', 'municipal_officer', 'department_admin', 'super_admin')),
  display_name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jurisdictions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wards (
  id TEXT PRIMARY KEY,
  ward_number TEXT NOT NULL,
  name TEXT NOT NULL,
  jurisdiction_id TEXT NOT NULL REFERENCES jurisdictions(id) ON DELETE CASCADE,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  boundary_geojson TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (jurisdiction_id, ward_number)
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  auth_user_id TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'municipal_officer', 'department_admin', 'super_admin')),
  role_id TEXT REFERENCES roles(id),
  ward_id TEXT REFERENCES wards(id),
  avatar_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'bn')),
  email_verified INTEGER NOT NULL DEFAULT 0,
  email_verification_token TEXT,
  password_reset_token TEXT,
  password_reset_expires_at TEXT,
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  contribution_level TEXT NOT NULL DEFAULT 'Civic Starter',
  notification_preferences TEXT NOT NULL DEFAULT '{"in_app":true,"email":true,"push":false,"nearby_alerts":true}',
  accessibility_preferences TEXT NOT NULL DEFAULT '{"high_contrast":false,"text_scale":"md","low_bandwidth":false}',
  is_active INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS officers (
  id TEXT PRIMARY KEY,
  profile_id TEXT UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  employee_code TEXT UNIQUE NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id),
  jurisdiction_id TEXT REFERENCES jurisdictions(id),
  ward_id TEXT REFERENCES wards(id),
  designation TEXT NOT NULL DEFAULT 'Municipal Field Officer',
  is_available INTEGER NOT NULL DEFAULT 1,
  active_workload INTEGER NOT NULL DEFAULT 0 CHECK (active_workload >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_categories (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  default_department_id TEXT REFERENCES departments(id),
  icon_name TEXT NOT NULL DEFAULT 'AlertTriangle',
  sensitive_infra_weight INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS routing_rules (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES complaint_categories(id) ON DELETE CASCADE,
  ward_id TEXT REFERENCES wards(id) ON DELETE SET NULL,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  priority_boost INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sla_rules (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES complaint_categories(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  target_hours INTEGER NOT NULL CHECK (target_hours > 0),
  warning_threshold_pct INTEGER NOT NULL DEFAULT 75,
  escalation_role TEXT NOT NULL DEFAULT 'department_admin',
  is_demo_target INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (category_id, severity)
);

CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  tracking_id TEXT UNIQUE NOT NULL,
  idempotency_key TEXT UNIQUE,
  citizen_id TEXT NOT NULL REFERENCES profiles(id),
  category_id TEXT NOT NULL REFERENCES complaint_categories(id),
  department_id TEXT REFERENCES departments(id),
  jurisdiction_id TEXT REFERENCES jurisdictions(id),
  ward_id TEXT REFERENCES wards(id),
  assigned_officer_id TEXT REFERENCES officers(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'draft', 'submitted', 'under_review', 'acknowledged', 'assigned',
      'in_progress', 'awaiting_info', 'resolved', 'citizen_verified',
      'closed', 'rejected', 'reopened', 'escalated'
    )
  ),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  priority_score INTEGER NOT NULL DEFAULT 50 CHECK (priority_score BETWEEN 0 AND 100),
  priority_level TEXT NOT NULL DEFAULT 'medium' CHECK (priority_level IN ('low', 'medium', 'high', 'critical')),
  requires_human_review INTEGER NOT NULL DEFAULT 0,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  suspicious_reason TEXT,
  device_lat REAL,
  device_lng REAL,
  device_accuracy_m REAL,
  verified_lat REAL,
  verified_lng REAL,
  address TEXT,
  landmark TEXT,
  affected_citizens_estimate INTEGER NOT NULL DEFAULT 1,
  endorsement_count INTEGER NOT NULL DEFAULT 0,
  weather_context TEXT,
  sla_due_at TEXT,
  estimated_resolution_at TEXT,
  resolved_at TEXT,
  closed_at TEXT,
  rejection_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  reported_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_images (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  uploaded_by TEXT NOT NULL REFERENCES profiles(id),
  stage TEXT NOT NULL DEFAULT 'initial' CHECK (stage IN ('initial', 'before_work', 'ongoing_work', 'after_work', 'reopen')),
  capture_source TEXT NOT NULL DEFAULT 'camera' CHECK (capture_source IN ('camera', 'gallery', 'video')),
  storage_path TEXT NOT NULL,
  thumbnail_path TEXT,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  perceptual_hash TEXT,
  quality_score REAL,
  is_blurred_public INTEGER NOT NULL DEFAULT 0,
  device_lat REAL,
  device_lng REAL,
  captured_at TEXT NOT NULL DEFAULT (datetime('now')),
  exif_stripped INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_assignments (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id),
  officer_id TEXT REFERENCES officers(id),
  assigned_by TEXT REFERENCES profiles(id),
  assignment_method TEXT NOT NULL DEFAULT 'auto' CHECK (assignment_method IN ('auto', 'manual', 'reassigned')),
  accepted_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_status_history (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_by TEXT REFERENCES profiles(id),
  remarks TEXT,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_endorsements (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (complaint_id, user_id)
);

CREATE TABLE IF NOT EXISTS complaint_followers (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (complaint_id, user_id)
);

CREATE TABLE IF NOT EXISTS complaint_comments (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  is_official INTEGER NOT NULL DEFAULT 0,
  is_flagged INTEGER NOT NULL DEFAULT 0,
  flag_reason TEXT,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS complaint_feedback (
  id TEXT PRIMARY KEY,
  complaint_id TEXT UNIQUE NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  citizen_id TEXT NOT NULL REFERENCES profiles(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  verified_resolved INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  complaint_id TEXT REFERENCES complaints(id) ON DELETE SET NULL,
  dedupe_key TEXT UNIQUE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'push')),
  delivery_status TEXT NOT NULL DEFAULT 'sent' CHECK (delivery_status IN ('pending', 'sent', 'failed')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  is_read INTEGER NOT NULL DEFAULT 0,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reward_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  complaint_id TEXT REFERENCES complaints(id) ON DELETE SET NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  badge_icon TEXT NOT NULL,
  points_threshold INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_achievements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  earned_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS escalations (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  level INTEGER NOT NULL DEFAULT 1,
  escalated_to_role TEXT NOT NULL,
  reason TEXT NOT NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  ip_address TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ai_analysis (
  id TEXT PRIMARY KEY,
  complaint_id TEXT REFERENCES complaints(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  suggested_category TEXT,
  suggested_title TEXT,
  suggested_description TEXT,
  estimated_severity TEXT,
  recommended_department TEXT,
  confidence_score REAL,
  quality_issues TEXT,
  duplicate_candidates TEXT,
  fraud_signals TEXT,
  raw_response TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS background_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  run_after TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS surveys (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  options TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS survey_responses (
  id TEXT PRIMARY KEY,
  survey_id TEXT NOT NULL REFERENCES surveys(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  selected_option TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (survey_id, user_id)
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  department_id TEXT REFERENCES departments(id),
  priority TEXT NOT NULL DEFAULT 'info',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  ward_id TEXT REFERENCES wards(id),
  event_date TEXT NOT NULL,
  participants_count INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS campaign_participants (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category_id);
CREATE INDEX IF NOT EXISTS idx_complaints_department ON complaints(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_ward ON complaints(ward_id);
CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON complaints(citizen_id);
CREATE INDEX IF NOT EXISTS idx_complaints_officer ON complaints(assigned_officer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority_score DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaint_images_hash ON complaint_images(perceptual_hash);
`;

export function isPgMode() {
  return Boolean(env.databaseUrl);
}

function normalizeSqlForPg(sql) {
  let out = sql
    .replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO')
    .replace(/datetime\('now'\)/gi, 'NOW()')
    .replace(/datetime\('now',\s*'-1 hour'\)/gi, "(NOW() - INTERVAL '1 hour')")
    .replace(/strftime\('%Y-%m',\s*([^)]+)\)/gi, "to_char($1, 'YYYY-MM')");
  if (/INSERT\s+INTO/i.test(out) && /INSERT\s+OR\s+IGNORE\s+INTO/i.test(sql) && !/ON\s+CONFLICT/i.test(out)) {
    out = `${out} ON CONFLICT DO NOTHING`;
  }
  let idx = 0;
  return out.replace(/\?/g, () => `$${++idx}`);
}

export async function initDatabase(customSqlitePath = null) {
  if (initialized) return;

  if (isPgMode() && !customSqlitePath) {
    pgPool = new pg.Pool({
      connectionString: env.databaseUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
    await pgPool.query('SELECT 1');
    logger.info('Connected to PostgreSQL database pool');
    initialized = true;
    return;
  }

  const dbPath = customSqlitePath || env.sqlitePath;
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec(SQLITE_SCHEMA);
  initialized = true;
  logger.info('Initialized local SQLite database', { dbPath });
}

export function getSqliteDb() {
  if (!sqliteDb) {
    throw new Error('SQLite database not initialized. Call initDatabase() first.');
  }
  return sqliteDb;
}

export async function query(sql, params = []) {
  if (!initialized) await initDatabase();
  if (pgPool) {
    const res = await pgPool.query(normalizeSqlForPg(sql), params);
    return res.rows;
  }
  const stmt = sqliteDb.prepare(sql);
  return stmt.all(...params);
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

export async function execute(sql, params = []) {
  if (!initialized) await initDatabase();
  if (pgPool) {
    const res = await pgPool.query(normalizeSqlForPg(sql), params);
    return { changes: res.rowCount };
  }
  const stmt = sqliteDb.prepare(sql);
  const info = stmt.run(...params);
  return { changes: info.changes, lastInsertRowid: info.lastInsertRowid };
}

export async function withTransaction(fn) {
  if (!initialized) await initDatabase();
  if (pgPool) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const tx = {
        query: async (s, p = []) => (await client.query(normalizeSqlForPg(s), p)).rows,
        queryOne: async (s, p = []) => (await client.query(normalizeSqlForPg(s), p)).rows[0] || null,
        execute: async (s, p = []) => {
          const r = await client.query(normalizeSqlForPg(s), p);
          return { changes: r.rowCount };
        },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  sqliteDb.exec('BEGIN IMMEDIATE');
  try {
    const tx = {
      query: async (s, p = []) => sqliteDb.prepare(s).all(...p),
      queryOne: async (s, p = []) => sqliteDb.prepare(s).get(...p) || null,
      execute: async (s, p = []) => sqliteDb.prepare(s).run(...p),
    };
    const result = await fn(tx);
    sqliteDb.exec('COMMIT');
    return result;
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    throw err;
  }
}

export async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  initialized = false;
}
