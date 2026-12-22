# MaintainIQ — Deployment Guide

## Recommended: one Vercel project (frontend + API together)

The repo root is a single Vercel project. `vercel.json` at the root
wires everything:

- **Frontend:** `client/` Vite build → `client/dist`, SPA rewrite to
  `index.html`
- **API:** Express app (`server/src/app.js`) runs as a serverless
  function via `api/index.js`; `/api/*` and `/uploads/*` rewrite to
  it with the original URL preserved
- **Build:** `npx prisma generate --schema server/prisma/schema.prisma`
  then the client build (Prisma client includes the
  `rhel-openssl-3.0.x` engine Vercel needs)
- **Function:** `maxDuration: 30` so AI triage has room to finish

Same origin for frontend + API means **no CORS pain and the refresh
cookie just works** with `COOKIE_SAME_SITE=lax`. The client calls the
relative `/api/v1` by default — do **not** set `VITE_API_URL` on
Vercel.

### Steps

1. **Database (Neon):** create a project at neon.tech. You need two
   forms of the connection string:
   - **Pooled** (host contains `-pooler`) → goes in Vercel env. Add
     `?sslmode=require&pgbouncer=true&connection_limit=1`.
     Serverless functions open many short-lived connections; the
     pooler + `connection_limit=1` prevents exhausting Neon.
   - **Direct** (no `-pooler`) → used only from your laptop for
     migrations/seed. Migrations cannot run through the pooler.
2. **Migrate + seed from your laptop** (once, and after any schema
   change). In `server/.env` put the **direct** URL, then:
   ```bash
   npm run db:deploy --workspace=server   # prisma migrate deploy
   npm run db:seed --workspace=server     # first time only
   ```
   Change the demo seed passwords before sharing the link (seed env
   vars `SEED_ADMIN_PASSWORD` etc., or reset via the Users page).
3. **Import the repo in Vercel:** Add New → Project → import this
   GitHub repo. Root directory: **repo root** (not `client/`).
   Framework preset: **Other**. Build/output settings come from
   `vercel.json` — don't override them in the dashboard.
4. **Environment variables** (Production + Preview):

   ```bash
   NODE_ENV=production
   DATABASE_URL=postgresql://...-pooler.../neondb?sslmode=require&pgbouncer=true&connection_limit=1
   JWT_ACCESS_SECRET=<openssl rand -hex 32>
   CLIENT_URL=https://<your-project>.vercel.app
   COOKIE_SAME_SITE=lax
   AI_PROVIDER=gemini            # or openai / none (fallback triage)
   AI_API_KEY=<your key>
   # AI_MODEL=                   # optional override
   # SMTP_*                      # optional; admin reset links work without
   ```

   `CLIENT_URL` is used for password-reset links and CORS; set it to
   the production domain after the first deploy, then redeploy.
   Never put secrets in `VITE_*` variables — they ship to the browser.
5. **Deploy**, then run the smoke test below.

### Known limits on Vercel

- **Evidence photos are ephemeral.** The function filesystem is
  read-only except `/tmp`, so uploads land in `/tmp/maintainiq-uploads`
  and disappear on cold start/redeploy. The issue record and AI
  triage survive; the photo file may not. For permanent photos move
  uploads to Cloudinary/S3/Vercel Blob — `server/src/middleware/upload.js`
  is the single place to change (`UPLOAD_DIR` env overrides the path
  on hosts with a real disk).
- **Cold starts:** first request after idle pays Node + Prisma engine
  startup (a few seconds). Normal for serverless.
- **AI timeout:** function cap is 30s (`maxDuration` in
  `vercel.json`); triage already retries/falls back to smart rules
  well inside that.

## Alternative: split hosting (Render/Railway API + Vercel/Netlify frontend)

Still supported by the same code:

- API host: root `server`, build `npm install && npx prisma generate`,
  start `npx prisma migrate deploy && node src/index.js`, env as above
  but `COOKIE_SAME_SITE=none` (cross-domain cookie, HTTPS required)
  and `CLIENT_URL` = the frontend origin.
- Frontend host: root `client`, build `npm run build`, output `dist`,
  SPA rewrite to `/index.html`, env
  `VITE_API_URL=https://your-api.onrender.com/api/v1`.

## Smoke test

1. `https://<your-project>.vercel.app/api/v1/health` → `{"status":"ok",...}`
2. Open the frontend, log in as admin, refresh — stay logged in.
3. Register an asset, open its public page in a private window
   (cold load must render, not blank).
4. Report an issue with a photo; confirm AI triage appears.
5. Assign the technician, walk the issue to Resolved, check the
   tracking page and the asset history.
