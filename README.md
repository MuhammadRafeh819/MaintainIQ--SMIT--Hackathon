# MaintainIQ

**Scan. Report. Diagnose. Maintain.**

AI-powered QR maintenance and asset-history platform. Admins register
assets and print QR labels; anyone can scan a label and report a
problem in under a minute — no account needed. AI triages the report
(category, priority, possible causes, safety warnings), a human
reviews and assigns a technician, and every step lands in the asset's
permanent history with a preventive-service schedule on top.

> Rebuilt from the SMIT hackathon version (vanilla JS + Supabase) into
> React + own Express API + own PostgreSQL database, phase by phase.
> See [docs/REBUILD.md](docs/REBUILD.md) for the full build log.

## Demo accounts (local seed)

| Role       | Email                    | Password      |
| ---------- | ------------------------ | ------------- |
| Admin      | `admin@maintainiq.local` | `Admin@12345` |
| Technician | `tech@maintainiq.local`  | `Tech@12345`  |

## Features

- **Assets + QR** — registry with search/filter/sort, auto asset codes,
  immutable public QR links, bulk label sheet, retire-not-delete
- **Public reporting** — 4-step wizard, evidence photos, duplicate
  detection, tracking number + public tracking page, rate-limited
- **AI Issue Triage** — server-side structured triage (OpenAI/Gemini)
  validated with Zod, editable by the reporter, human decision stays
  authoritative; rule-based fallback when no key is configured
- **Issues workflow** — API-enforced status transitions, assignment,
  technician ownership (own issues only), resolution notes, asset
  status auto-sync, full timeline
- **Maintenance + history** — preventive/corrective records, parts and
  cost, auto next-service date (+90 days), overdue/due-soon schedule,
  append-only asset history
- **Dashboard + users** — action-first KPIs, needs-attention lists,
  14-day trend chart, invite-only accounts, role management,
  deactivation revokes sessions instantly
- **Password reset** — self-service forgot-password with generic response (no account enumeration), 1-hour single-use hashed tokens, optional SMTP email, admin-generated reset links when SMTP is off, all sessions revoked on reset
- **Security** — bcrypt password hashing, 15-minute JWT access tokens
  in memory, rotating httpOnly refresh cookies with reuse detection,
  backend-enforced authorization on every route, Zod validation
  everywhere, Helmet headers, rate limiting, public pages never expose
  serial numbers, notes, or reporter contact

## Tech stack

| Layer    | Tech |
| -------- | ---- |
| Frontend | React 19, Vite, React Router, Tailwind CSS v4, shadcn/ui (Radix), TanStack Query, React Hook Form + Zod, Sonner, Recharts, Motion, Lucide |
| Backend  | Node.js, Express, Prisma, PostgreSQL, JWT, bcryptjs, Multer, Helmet, Pino |
| AI       | OpenAI / Gemini (server-side, structured JSON + Zod), rule-based fallback |

## Run locally

Prerequisites: Node 20+, a PostgreSQL database (local or Neon).

```bash
npm install

# server/.env  (copy from server/.env.example)
#   DATABASE_URL=postgresql://...
#   JWT_ACCESS_SECRET=<long random string, min 32 chars>
#   AI_PROVIDER=openai|gemini|none   (optional)
#   AI_API_KEY=...                    (your own key, optional)

npm run db:migrate --workspace=server   # apply migrations
npm run db:seed    --workspace=server   # demo users + assets
npm run dev                             # API :5000 + client :5173
```

Open http://localhost:5173 and log in with the demo admin account.
Scan-flow test: open any asset, open its public page, report an
issue, then watch it appear in the Issues queue with AI triage.

## API overview

Base: `/api/v1` · Auth: `Authorization: Bearer <accessToken>` ·
Errors: `{ error: { code, message, fields? } }`

| Area        | Endpoints |
| ----------- | --------- |
| Health      | `GET /health` |
| Auth        | `POST /auth/login` `POST /auth/refresh` `POST /auth/logout` `GET /auth/me` `POST /auth/invite` `GET /auth/invites` `DELETE /auth/invites/:id` `POST /auth/accept-invite` `POST /auth/forgot-password` `POST /auth/reset-password` `POST /auth/users/:id/reset-link` (admin) |
| Users       | `GET /users` `GET /users/technicians` `PATCH /users/:id` (admin) |
| Assets      | `GET /assets` `POST /assets` `GET /assets/:id` `PATCH /assets/:id` `POST /assets/:id/retire` `GET /assets/:id/history` |
| Public      | `GET /public/assets/:publicId` `POST /public/assets/:publicId/triage` `POST /public/assets/:publicId/issues` `GET /public/track/:issueNumber` |
| Issues      | `GET /issues` `GET /issues/my-work` `GET /issues/:id` `PATCH /issues/:id` `PATCH /issues/:id/assign` `POST /issues/:id/transition` `POST /issues/:id/ai-triage` |
| Maintenance | `POST /maintenance` `GET /maintenance` `GET /maintenance/schedule` |
| Dashboard   | `GET /dashboard/summary` |

## Project structure

```text
client/   React app (features/, components/ui = shadcn-style, lib/)
server/   Express API (modules/<feature>/ routes+service+schema, prisma/)
docs/     REBUILD.md build log, DEPLOY.md deployment guide
```

## Deployment

See [docs/DEPLOY.md](docs/DEPLOY.md) — Neon (Postgres) + Render/Railway
(API) + Vercel/Netlify (frontend), with the exact env vars, including
`COOKIE_SAME_SITE=none` for cross-domain refresh cookies.
