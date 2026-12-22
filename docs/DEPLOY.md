# MaintainIQ — Deployment Guide

Stack: **Neon** (PostgreSQL) + **Render or Railway** (API) +
**Vercel or Netlify** (frontend). All have free tiers suitable for a
demo. Docker/AWS/Redis are intentionally parked.

## 1. Database (Neon)

1. Create a project at neon.tech, copy the connection string.
2. It becomes `DATABASE_URL` on the API host. Keep `?sslmode=require`.

## 2. API (Render / Railway)

- Root directory: `server`
- Build command: `npm install && npx prisma generate`
- Start command: `npx prisma migrate deploy && node src/index.js`
  (check `server/package.json` for the exact start script)

Environment variables:

```bash
NODE_ENV=production
DATABASE_URL=postgresql://...        # from Neon
JWT_ACCESS_SECRET=<openssl rand -hex 32>
CLIENT_URL=https://your-frontend.vercel.app
COOKIE_SAME_SITE=none                # frontend and API are cross-domain
AI_PROVIDER=openai                   # or gemini / none
AI_API_KEY=<your key>                # optional; fallback runs without it
SEED_ADMIN_EMAIL=admin@yourdomain.com
SEED_ADMIN_PASSWORD=<strong password>
SEED_TECH_EMAIL=tech@yourdomain.com
SEED_TECH_PASSWORD=<strong password>
```

After first deploy, run the seed once (Render shell / Railway CLI):
`npm run db:seed --workspace=server` from repo root, or the equivalent
inside `server/`. Change demo passwords before sharing the link.

> Evidence photos are stored on local disk. On free hosts the disk is
> ephemeral — photos survive until the next deploy/restart. For a
> permanent setup move uploads to Cloudinary/S3 (the upload middleware
> is the single place to change).

## 3. Frontend (Vercel / Netlify)

- Root directory: `client`
- Build command: `npm run build` · Output: `dist`
- SPA rewrite: all routes → `/index.html`
  (Vercel: `vercel.json` rewrites; Netlify: `_redirects` with `/* /index.html 200`)

Environment variable:

```bash
VITE_API_URL=https://your-api.onrender.com/api/v1
```

Then set the API's `CLIENT_URL` to the deployed frontend origin and
redeploy the API (CORS + cookie origin must match exactly).

## 4. Smoke test

1. Open the frontend, log in as admin.
2. Register an asset, open its public page in a private window.
3. Report an issue with a photo; confirm AI triage appears.
4. Assign the technician, walk the issue to Resolved, check the
   tracking page and the asset history.
5. Refresh the page — you should stay logged in (refresh cookie).
