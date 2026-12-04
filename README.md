# GrantRadar

**Never Miss an Opportunity.**

GrantRadar is a scholarship and academic funding intelligence platform. It discovers
opportunities from authoritative official sources, preserves evidence for every claim,
tracks changes over time, and clearly communicates how reliable and fresh each piece of
information is.

> **Honesty policy:** GrantRadar never invents scholarship names, deadlines, funding
> amounts, or eligibility rules. Missing information stays explicitly unknown and is
> displayed as *unconfirmed*. A record is only *verified* when authoritative evidence
> from the provider supports it.

## What is implemented (MVP)

- Public landing + discovery page: search, level/status filters, pagination
- Opportunity detail drawer with evidence links and full change history
- Source registry with per-source adapter status and health (`/sources` view + `/api/sources`)
- 7 source adapters (6 sources + 1 discovered-parked/disabled — see `docs/DATA_SOURCES.md`)
- Discovery pipeline: fetch (timeout, backoff, rate limit, conditional requests) →
  extract → normalize → deadline classification → dedup fingerprint → evidence capture →
  verification → persistence with version history
- Deadline safety: exact / rolling / multiple-rounds / not-announced / ambiguous / unknown;
  ambiguous wording is **never** converted into an invented date
- Bounded, resumable, idempotent scheduled discovery via Cloudflare Cron Triggers
  (max N sources per run, per-hour idempotency keys, stale-lock recovery)
- Expiry sweep for confirmed past deadlines
- Admin API (`/api/admin/*`) protected by token-hash authentication: job history,
  source checks, system events, manual discovery trigger
- Persistent Cloudflare D1 database with migrations (14 tables)
- Automated tests (39) and documentation

## Tech stack

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (light/dark themes, responsive, accessible)
- **API/Worker:** Cloudflare Workers (TypeScript, zero runtime dependencies)
- **Database:** Cloudflare D1 (SQLite) with SQL migrations
- **Scheduling:** Cloudflare Cron Triggers (`0 */6 * * *`, bounded per run)

## Getting started

Requirements: Node.js 20.19+ (Node 24 used for the verified build), npm.

```bash
npm install                 # install dependencies
npm run db:migrate:local    # apply D1 migrations locally (creates .wrangler state)
npm run db:seed:local       # seed the source registry (idempotent)
npm run dev                 # Vite dev server on :5173 (proxies /api to :8787)
npx wrangler dev            # Worker + API + SPA on :8787 (second terminal)
```

Open `http://127.0.0.1:8787` for the full app (SPA + API from the Worker).

### Tests and build

```bash
npm test        # Vitest: 39 unit/integration tests
npm run build   # tsc -b && vite build → dist/
```

### End-to-end pipeline proof (live network)

```bash
node scripts/e2e-nuffic-live.mjs
```

Fetches the live Nuffic scholarships page (robots.txt-reviewed, permitted), extracts
candidates, and persists them into the local D1 database with evidence and version
history, then re-runs to prove idempotency. Verified 2026-12-03: 5 opportunities created.

## Project layout

```
app/
├── migrations/0001_init.sql       # full schema (14 tables, FKs, indexes)
├── scripts/                       # seed + e2e verification scripts
├── src/
│   ├── client/                    # React SPA (pages, components, hooks)
│   ├── shared/types.ts            # canonical domain types
│   └── worker/                    # Cloudflare Worker
│       ├── index.ts               # routes + cron handler
│       ├── router.ts, db.ts       # tiny zero-dep router + D1 helpers
│       ├── discovery.ts           # bounded/resumable orchestrator
│       ├── pipeline/              # deadline, dedupe, verify, persist, fetcher
│       └── adapters/              # 7 source adapters + registry
├── tests/                         # Vitest suites (39 tests)
├── vite.config.ts / vitest.config.ts / wrangler.toml
└── docs/                          # ARCHITECTURE, DATA_SOURCES, DEPLOYMENT, SECURITY, OPERATIONS, FINAL_REPORT
```

## Configuration

Copy `.env.example` for local values. Secrets are **never** committed; in production use
`wrangler secret put ADMIN_TOKEN` (the Worker stores only its SHA-256 hash in
`ADMIN_TOKEN_HASH`). See `docs/SECURITY.md`.

## Documentation

- `docs/ARCHITECTURE.md` — system design, pipeline, data model
- `docs/DATA_SOURCES.md` — source registry, adapter status, robots.txt reviews
- `docs/DEPLOYMENT.md` — Cloudflare deployment steps and free-tier notes
- `docs/SECURITY.md` — threat model and controls
- `docs/OPERATIONS.md` — runbooks for scheduled jobs, failures, admin tasks
- `docs/FINAL_REPORT.md` — verified results, adapter status, known limitations

## Demo limitations (current state)

- Discovery runs against registered sources; only sources whose adapters are
  live-verified produce records. Four adapters are fixture-tested only — their
  endpoints were not reachable from the build environment, so they have produced
  no live records yet. This is stated honestly rather than padded.
- User accounts, saved searches, notifications, and matching are **Release 1** items
  (schema tables exist; features not activated).
- No paid services are used or required.
