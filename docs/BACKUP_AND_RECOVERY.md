# Backup, Recovery & Monitoring

## Database Backup & Restoration
### PostgreSQL / Supabase
- Daily automated snapshots are managed via Supabase Dashboard (or `pg_dump --format=custom --no-owner "$DATABASE_URL" > civiccare_backup.dump`).
- Restore: `pg_restore --clean --if-exists -d "$DATABASE_URL" civiccare_backup.dump`.

### Local SQLite Mode
- Backup: Copy `backend/data/civiccare.db` (along with `-wal` / `-shm` or run SQLite `.backup`).
- Restore: Replace `backend/data/civiccare.db` while backend is stopped.

## Monitoring Recommendations
- Poll `/api/v1/health` every 60s via UptimeRobot / BetterStack.
- Ingest structured JSON logs from stdout (`backend/src/config/logger.js`) into Render/Railway log drains.
- Monitor `audit_logs` and `escalations` tables daily via the Super Admin Dashboard.

