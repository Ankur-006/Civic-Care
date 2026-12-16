# CivicCare Architecture

## System Overview
CivicCare uses a decoupled React + Vite PWA frontend and a Node.js + Express REST + Socket.IO backend backed by PostgreSQL/PostGIS (via Supabase) in production and built-in SQLite (`node:sqlite`) for zero-config local development.

## Security & Privacy Controls
- **Authentication & RBAC**: JWT + Supabase Auth token verification (`backend/src/middleware/auth.js`), server-side role enforcement (`requireRole`, `ensureOfficerComplaintAccess`). Client-supplied roles are ignored during registration.
- **Database Isolation**: Supabase Row Level Security (`supabase/migrations/002_rls_policies.sql`) protects citizen drafts, notifications, reward transactions, and audit logs.
- **Media Protection**: Uploaded photos are auto-oriented, compressed, stripped of EXIF metadata via `sharp`, stored privately, and accessed exclusively via time-limited HMAC signed URLs or Supabase signed URLs.
- **Reliability**: Idempotency keys prevent duplicate complaint submissions during offline PWA IndexedDB sync or network retries.

## Graceful Degradation (Zero-Key Operation)
- **No `DATABASE_URL`**: Automatically persists to `backend/data/civiccare.db` (SQLite).
- **No `GEMINI_API_KEY`**: Falls back to local image quality & keyword classifier (`provider: 'civiccare-local-heuristic'`).
- **No `GOOGLE_MAPS_API_KEY`**: Uses OpenStreetMap + Leaflet interactive maps & Nominatim reverse geocoding.
- **No `OPENWEATHER_API_KEY`**: Uses free Open-Meteo API with 2.5s timeout fallback.

