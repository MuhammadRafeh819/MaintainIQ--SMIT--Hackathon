# MaintainIQ Rebuild — Phase Log

Converting the hackathon version (vanilla JS + Supabase, kept at repo root
for now) to React + our own Express API + PostgreSQL/Prisma.
Docker / AWS / Redis are parked until the core product works.

Approved decisions (2026-12-22): PostgreSQL + Prisma · light UI with
deep-navy sidebar · invite-only users (no public registration).

## Phase 1 — Scaffold ✅

Monorepo with npm workspaces:

```text
client/   React + Vite + Tailwind + React Router + TanStack Query
server/   Node + Express, Zod-validated env, central error handler
```

Run it (two terminals, from repo root):

```bash
npm install
npm run dev:server   # API  -> http://localhost:5000/api/v1/health
npm run dev:client   # Web  -> http://localhost:5173
```

Checkpoint: the dashboard shows "Connected — maintainiq-api is ok",
proving React → API client → Vite proxy → Express works end to end.

## Phase 2 — Database + Auth ✅

PostgreSQL + Prisma (`users`, `refresh_tokens`, `invites`), bcryptjs
cost 12, JWT access token (15m, in memory on the client), rotating
refresh token in an httpOnly cookie (hash stored, reuse revokes all
sessions), invite-only onboarding, `requireAuth` + `requireRole`
middleware, Zod validation on every auth input, login + invite pages,
protected app shell.

Setup (after Phase 1 commands):

```bash
cp server/.env.example server/.env   # fill DATABASE_URL + JWT_ACCESS_SECRET
npm run db:generate --workspace=server
npm run db:migrate --workspace=server
npm run db:seed --workspace=server
npm run dev:server
npm run dev:client
```

Demo logins (dev only): `admin@maintainiq.local / Admin@12345`,
`tech@maintainiq.local / Tech@12345`.

Checkpoint: admin logs in; technician calling `GET /api/v1/users`
gets **403 from the API**; tampered token gets 401; refresh rotates
and reuse of an old refresh token revokes every session.

Note on RLS: Supabase needed Row-Level Security because the frontend
talked to the database directly. Here the browser never reaches the
database — Express enforces role + ownership on every request, which
replaces RLS as the authorization boundary.

## Phase 3 — Assets + QR ✅

`assets` + append-only `asset_history` tables. Asset CRUD API
(search/filter/sort/pagination, admin-only writes, technician read),
auto-generated unique codes (`ELEC-ROOM12-9643`, duplicates → 409),
immutable `publicId` as the QR target (renaming/moving an asset never
breaks printed labels), retire-instead-of-delete so history survives,
history written in the same transaction as every change.

UI: asset registry (table + mobile cards, filters, bulk-select),
create/edit drawer, asset detail (QR card with copy/download/print
label, details, history timeline), bulk QR label sheet, and the
mobile public asset page at `/a/:publicId` (safe fields only —
serial/notes/technician never leave the API; retired and not-found
states included). Seed now creates 4 demo assets.

Checkpoint: create "Classroom Projector 01" → open its QR public page
on a phone; duplicate code is rejected; technician creating an asset
gets 403.

## Phase 4 — Public Reporting ✅

`issues` table (full status/priority model, AI fields ready for
Phase 8). Public report endpoint (multipart, up to 3 evidence photos
JPG/PNG/WebP ≤5 MB, random filenames, local disk in dev), issue
numbers `ISS-2026-0001`, asset auto-flips to `ISSUE_REPORTED`,
duplicate-category flagging, retired assets reject reports, rate
limiting on public endpoints (20 reports/hour/IP), reporter tracking
at `/track/:issueNumber` with safe fields + timeline.

UI: 4-step mobile report wizard (Problem → Evidence → Your Details →
Review) with open-report warning, success screen with tracking
number/link, tracking page, and a read-only internal Issues queue.

Checkpoint: scan projector QR → report with photo → get
`ISS-2026-0001` → tracking page shows Reported; asset shows Issue
Reported in the registry.

## Phase 5 — Issues Workflow ✅

Controlled transition map enforced by the API (invalid jumps → 400
with the allowed list). Admin assigns/reassigns/unassigns (status
follows), triages priority/category, closes and reopens. A technician
can only move their own assigned issue (inspection → maintenance →
waiting for parts → resolved) and resolving requires resolution
notes. Asset status syncs automatically (Under Inspection / Under
Maintenance / back to Operational when no open issues remain), and
every step lands in asset history + the reporter's tracking timeline.

UI: issue detail with workflow stepper, evidence photos, reporter and
asset panels, assignment dropdown, triage controls, transition
buttons with timeline notes, full timeline; technician My Work page;
asset detail now lists its real issues.

Checkpoint: report → admin assigns → technician inspects, maintains,
resolves with notes → admin closes; tracking page shows every step.

## Phase 6 — Maintenance + History ✅

`maintenance_records` (type, parts, cost, technician, optional linked
issue). Recording preventive service updates the asset's last/next
service dates (next defaults to +90 days) and writes
`MAINTENANCE_COMPLETED` history in the same transaction. Technicians
record only on assets/issues assigned to them; admins record for
anyone. Schedule API computes Overdue / Due-soon (7d) / Upcoming
server-side.

UI: Schedule page (summary cards, grouped urgency list, record
service inline), maintenance drawer, records list on asset detail.

Checkpoint: seeded AC shows Overdue → record its service → it moves
to Upcoming with next date +90 days, history shows the completion.

## Phase 7 — Dashboard + Users ✅

Dashboard summary API (KPIs, status/category/priority breakdowns,
critical-unassigned and overdue attention lists, 14-day issue trend,
maintenance cost total, average resolution time, recent issues and
activity). Action-first dashboard UI; technician variant highlights
My Work. User management: team list with role edit, deactivate
(revokes sessions immediately) / reactivate, self-lockout protection,
invite drawer with one-time link, pending-invite list + revoke.

Checkpoint: admin dashboard shows KPIs + attention lists; invite a
technician, accept, deactivate them, their session dies.

## Phase 8 — AI Issue Triage ✅

Server-side structured triage: category, priority, summary, possible
causes, safety warning, recommended action — validated with Zod
before anything is stored. Wizard review step shows the suggestion
with editable category/priority (human stays authoritative); issue
detail has an AI panel with Apply-suggestion and admin Re-run.
Report text is treated as untrusted data in the prompt.

Attach your own API key locally in `server/.env`:

```bash
AI_PROVIDER=openai        # or: gemini
AI_API_KEY=sk-...         # your key, never committed
AI_MODEL=                 # optional; defaults gpt-4o-mini / gemini-3.6-flash
```

With `AI_PROVIDER=none`, no key, a provider error, or invalid AI
output, a rule-based fallback triages instead (keyword category
detection, danger words → CRITICAL + safety warning), so the demo
never stops. The key never reaches the frontend.

Checkpoint: report "sparks and burning smell from socket" → review
step suggests Electrical/CRITICAL with a safety warning → submit →
issue detail shows the AI panel.

## Phase 9 — Polish + proof + deploy ✅

Libraries added where they earn their place:

- **shadcn/ui pattern** (Radix primitives + cva/clsx/tailwind-merge):
  Sheet drawers with focus trap, ConfirmDialog replacing
  `window.confirm`, AppSelect replacing every native `<select>`,
  Button/Skeleton primitives — all in MaintainIQ tokens
- **Sonner** toasts on every mutation (asset, issue, maintenance,
  users, AI triage)
- **Recharts** area chart for the 14-day issue trend, dashboard
  lazy-loaded; all routes code-split
- **Motion** subtle page transitions (180ms)
- Backend: **Helmet** headers, **express-rate-limit**, **Pino**
  structured request logs (auth/cookie headers redacted)

Proof: root `README.md` rewritten (features, stack, run-locally,
API table, demo accounts) and `docs/DEPLOY.md` added (Neon +
Render/Railway + Vercel/Netlify, exact env vars,
`COOKIE_SAME_SITE=none` for cross-domain refresh cookies, ephemeral
upload-disk warning). Actual deployment needs the owner's accounts.

Checkpoint: retire an asset and deactivate a user — real dialogs,
not browser popups; every action shows a toast; dashboard chart has
a tooltip.

Security hardening after Phase 9: login/accept-invite rate limits,
evidence magic-byte verification, and full password reset
(forgot/reset pages, hashed 1-hour single-use tokens, optional SMTP
via nodemailer, admin reset links, sessions revoked on reset).
124/124 API checks pass.

## Logic-fixes pass (2026-12-22, after A–Z live test)

- **Refresh grace:** concurrent refreshes racing one rotation
  (StrictMode double-effect, multi-tab) no longer revoke every
  session. A token revoked ≤15s ago gets a fresh session; older
  reuse keeps the theft response (all sessions revoked). Rotation
  is a conditional update so only one racer wins. (Supersedes the
  Phase 2 "reuse revokes all" wording for the grace window.)
- **Reporter urgency:** migration `20261222110000_logic_fixes`
  adds nullable `issues.reporter_urgency`. Public submit accepts
  `reporterUrgency` (LOW/MEDIUM/HIGH/CRITICAL) stored separately
  from final `priority` (still sent as `severity`); falls back to
  `severity` for older clients. Included in issue list/detail.
- **AI maintenance summary:** `POST /api/v1/issues/:id/maintenance-summary`
  (admin or assigned technician; 403 if `aiSummaryEnabled` is off;
  400 until a maintenance record exists). Returns
  `{ summary, source: 'gemini' | 'openai' | 'template' }` — same
  provider/env/fallback chain as triage, template fallback with
  the recorded facts when no key/provider fails. Issue text is
  treated as untrusted data in the prompt.
- **Dashboard needs-decision:** summary now returns
  `needsDecision` (ALL unassigned open issues, critical→low then
  oldest, capped at 10) + `needsDecisionTotal`; `criticalUnassigned`
  kept with its old HIGH/CRITICAL meaning. `/issues/my-work` stats
  add `assigned`, `inProgress`, `waiting` (existing fields kept).
- **Schedule:** groups are mutually exclusive by `nextServiceDate`
  — `overdue` (<today), `dueSoon` (today..+30d, was 7d),
  `upcoming` (>30d) — returned as arrays with summary counts equal
  to their lengths (+ `summary.total`); retired/no-date assets
  excluded everywhere. Recording service (direct or via resolve)
  requires next > performed, sets `lastServiceDate = performed`,
  next as given or +90 days for every type.
- **External vendor:** `technicianId: null` means external vendor;
  maintenance list/create and issue-detail records now carry
  `performedBy` (technician name or `"External vendor"`).
- **Settings public:** `/settings/public` also returns `timezone`
  and `aiSummaryEnabled`. Asset name/location are whitespace-
  normalized on create/update; category stays a closed enum.
  Seed backfills `ASSET_CREATED` history for seeded assets.

## Next

Owner steps: apply patch on laptop, attach AI key, test, commit,
deploy per docs/DEPLOY.md. Parked bonus: Docker, GitHub Actions CI,
Redis, AWS, email notifications, Cloudinary uploads.
