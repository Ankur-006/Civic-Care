# CivicCare Deployment Guide

## 1. Supabase (Database, Auth & Storage)
1. Create a free-tier Supabase project.
2. Enable the `postgis` extension in SQL Editor.
3. Run migrations in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_functions_and_indexes.sql`
4. Run `supabase/seed.sql` for base roles, departments, and achievements.
5. Create a **private** Storage bucket named `civiccare-evidence`.

## 2. Backend (Render or Railway)
1. Root directory: `backend`
2. Build command: `npm install`
3. Start command: `npm start`
4. Required Environment Variables:
   - `NODE_ENV=production`
   - `JWT_SECRET` (64+ random chars)
   - `SIGNED_URL_SECRET` (64+ random chars)
   - `FRONTEND_URL` (your Vercel URL)
   - `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - Optional: `GEMINI_API_KEY`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`

## 3. Frontend (Vercel)
1. Root directory: `frontend`
2. Build command: `npm run build`
3. Output directory: `dist`
4. Public Environment Variables:
   - `VITE_API_BASE_URL=https://<your-backend>/api/v1`
   - `VITE_SOCKET_URL=https://<your-backend>`
   - Optional: `VITE_GOOGLE_MAPS_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
5. Add a `vercel.json` SPA rewrite if deploying static routes (`/* -> /index.html`).

