# CivicCare – AI-Powered Crowdsourced Civic Issue Reporting & Resolution System

CivicCare connects citizens with municipal authorities through **live geo-tagged camera evidence**, **AI triage & duplicate detection**, **automated department routing**, **SLA escalation**, **Before & After citizen verification**, and **offline-ready PWA sync**.

---

## Key Features

- **Inbuilt Live Camera & Smart Evidence (`Capture & Report`)**: Rear/front camera switching, flashlight torch & zoom controls (where supported), video attachment, client-side compression, EXIF stripping, perceptual image hashing (`aHash`), private signed URL storage, and gallery upload fallback.
- **Zero-Key Graceful Fallback**: Runs out-of-the-box locally using Node's built-in `node:sqlite`, OpenStreetMap + Leaflet, Open-Meteo weather, and a local heuristic civic classifier—while supporting **Supabase (PostgreSQL + PostGIS + Auth + Storage)**, **Gemini AI**, and **Google Maps** in production.
- **4-Role RBAC Enforced on Backend & Database**:
  1. **Citizen**: Report issues, track timelines, verify Before/After fixes, earn Civic Coins & badges, download printable PDF receipts.
  2. **Municipal Officer**: Jurisdiction-scoped queue, accept assignments, capture Before/Ongoing/After resolution photos (required before marking Resolved).
  3. **Department Administrator** & **Super Administrator**: Analytics & Recharts dashboards, AI predictive hotspot forecasts (clearly distinguished from verified data), manual assignment, SLA configuration, escalation sweep, suspicious evidence review, audit logs, and CSV/PDF export.
- **PWA Offline Support & Multilingual UI**: IndexedDB offline draft/photo queue with idempotency keys, plus **English**, **Hindi (हिन्दी)**, and **Bengali (বাংলা)** translations, high-contrast mode, adjustable text size, and Web Speech voice-to-text.

---

## Project Structure

```text
CivicCare/
├── frontend/          # React + Vite + Tailwind + Framer Motion + Leaflet + Recharts PWA
├── backend/           # Node.js + Express + Socket.IO + Zod + Sharp + SQLite/Postgres
├── supabase/          # PostgreSQL + PostGIS migrations, RLS policies & seed.sql
├── docs/              # Architecture, Deployment & Backup/Recovery guides
├── .github/workflows/ # CI/CD GitHub Actions workflow
├── .env.example
└── docker-compose.yml
```

---

## Quick Start in VS Code

### 1. Prerequisites
- **Node.js 24+** (`node -v`) and **npm**

### 2. Environment Setup
```bash
cp .env.example .env
```
*(Leave `DATABASE_URL`, `SUPABASE_*`, and `GEMINI_API_KEY` blank for instant local SQLite + OSM + local AI mode.)*

### 3. Install & Run Backend
```bash
cd backend
npm install
npm run seed
npm run dev
```
- Backend API: `http://localhost:5000/api/v1`
- Swagger / OpenAPI Docs: `http://localhost:5000/api/docs`

### 4. Install & Run Frontend (in a second terminal)
```bash
cd frontend
npm install
npm run dev
```
- Frontend App: `http://localhost:5173`

### 5. Run Tests
```bash
# Backend integration, RBAC, upload & security tests
cd backend && npm test

# Frontend component tests & production build
cd frontend && npm test && npm run build
```

---

## Local Demonstration Accounts
*(Clearly marked `is_demo` in database and UI; auto-disabled in production unless `ALLOW_DEMO_SEED=true`.)*

| Role | Email | Password (`DEMO_SEED_PASSWORD`) |
| --- | --- | --- |
| Citizen | `citizen@civiccare.demo` | `CivicDemo#2026` |
| Municipal Officer (PWD) | `officer.pwd@civiccare.demo` | `CivicDemo#2026` |
| Department Admin | `deptadmin@civiccare.demo` | `CivicDemo#2026` |
| Super Admin | `superadmin@civiccare.demo` | `CivicDemo#2026` |

---

## Documentation
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Deployment Guide (Vercel, Render/Railway, Supabase)](docs/DEPLOYMENT.md)
- [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md)

