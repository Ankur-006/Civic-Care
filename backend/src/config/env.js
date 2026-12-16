import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, '../../../.env');
const backendEnv = path.resolve(__dirname, '../../.env');

dotenv.config({ path: rootEnv });
dotenv.config({ path: backendEnv });

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  jwtSecret:
    process.env.JWT_SECRET ||
    (isProd ? '' : 'civiccare-dev-jwt-secret-change-in-production-64chars-min'),
  signedUrlSecret:
    process.env.SIGNED_URL_SECRET ||
    (isProd ? '' : 'civiccare-dev-signed-url-secret-change-in-production'),
  sessionCookieName: process.env.SESSION_COOKIE_NAME || 'civiccare_session',
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 900000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX || 400),

  // Database & Supabase
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath:
    process.env.SQLITE_DB_PATH ||
    path.resolve(__dirname, '../../data/civiccare.db'),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'civiccare-evidence',

  // AI (optional)
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  openaiApiKey: process.env.OPENAI_API_KEY || '',

  // Maps & Weather (optional)
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  openWeatherApiKey: process.env.OPENWEATHER_API_KEY || '',

  // Email (optional)
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'CivicCare <noreply@civiccare.local>',
};

if (isProd && (!env.jwtSecret || !env.signedUrlSecret)) {
  throw new Error('JWT_SECRET and SIGNED_URL_SECRET must be set in production.');
}

