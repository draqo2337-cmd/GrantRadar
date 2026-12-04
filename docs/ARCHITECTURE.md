# GrantRadar Architecture

## Overview

A lightweight modular monolith deployed as a single Cloudflare Worker that serves both
the React SPA (via Workers static assets) and a JSON API, backed by Cloudflare D1 and
driven by Cron Triggers for scheduled discovery.

```
Official sources (robots-reviewed)
        │
        ▼
Source registry (D1 `sources`)  ──  Cron Trigger (every 6h, bounded)
        │
        ▼
Discovery orchestrator (discovery.ts)
  - selects due sources (max MAX_SOURCES_PER_RUN per run)
  - idempotency key per source per hour window
  - stale-lock recovery, per-source failure isolation
        │
        ▼
Source adapters (adapters/*.ts)
  - politeFetch: timeout, bounded retries + backoff + jitter,
    per-domain rate limit, conditional GET (ETag/If-Modified-Since)
  - parse(): pure function, fixture-testable, injected fetch in tests
        │
        ▼
Pipeline stages (pipeline/)
  1. deadline.ts     — classify exact/rolling/rounds/not_announced/ambiguous/unknown
  2. dedupe.ts       — deterministic fingerprint (URL path or normalized title+provider)
  3. verify.ts       — claim evaluation; verified only with authoritative HTTPS evidence
  4. persist.ts      — transactional insert/update, evidence rows, version snapshots
        │
        ▼
D1 database (14 tables)  ──  API routes (/api/*)  ──  React SPA
```

## Data model

Full DDL in `migrations/0001_init.sql`. Key tables (BLUEPRINTS.md §5):

| Table | Purpose |
|---|---|
| `sources` | official source registry: domain, access method, robots review, rate limit, `adapter_status` |
| `source_checks` | every fetch attempt: status, timing, ETag/Last-Modified, error kind |
| `opportunities` | canonical record: 25+ fields incl. deadline type/original/normalized/UTC/confidence |
| `opportunity_versions` | immutable version snapshots with changed-field lists |
| `source_evidence` | evidence URL + observed text + timestamp per opportunity |
| `discovery_jobs` | job log with idempotency keys, attempts, locks |
| `system_events` | structured operational diagnostics |
| `admin_audit_logs` | admin action trail |
| `users`, `user_preferences`, `saved_opportunities`, `user_matches`, `notifications` | Release 1 schema, present but not activated |

## Lifecycle states

`discovered → unverified → verified → updated → expired → archived`

- **verified** requires: HTTPS evidence URL on the provider's own domain + title +
  provider identity match (`verify.ts` is intentionally strict).
- **updated** is assigned when a previously verified record's meaningful fields change;
  the prior version is preserved in `opportunity_versions`.
- **expired** is set by the sweep when a `confirmed`/`stated` exact deadline passes.
- Transitions are auditable (version rows + `source_checks`).

## Deadline model

`classifyDeadline()` categorizes text and **never invents dates**:

- exact dates are normalized to UTC only when an explicit calendar date is present;
  end-of-day wording (`23:59`, `close of`) maps to `T23:59:59Z`
- seasonal/relative wording ("early 2026", "autumn 2026") → `ambiguous`, no date
- "rolling", "TBA", "two rounds" map to their categories
- unparseable deadline mentions → `unknown`
- impossible dates (31 February) are rejected

Original wording and any timezone are retained alongside the normalized value.

## Verification model

Claims tracked per record: provider identity, existence, eligibility, funding,
application URL, deadline. Each is true only when supported by HTTPS evidence from the
provider domain. `completeness_score` = supported claims / total claims.

## Job design

- **Bounded:** at most `MAX_SOURCES_PER_RUN` (default 3) sources per invocation;
  the rest are picked up on the next run.
- **Idempotent:** job key `discovery-<hourWindow>-source-<id>`; a successful job in the
  current window is never repeated.
- **Resumable:** jobs stuck `running` past their 10-minute lock are failed by the next
  run and retried on a later window.
- **Isolated:** adapter errors mark only that source's job failed; per-record
  persistence errors are logged to `system_events` and do not stop the batch.

## Frontend

React 19 SPA, view state without page reloads, semantic tokens for light/dark themes
(dark default), accessible drawer (focus trap, Escape, focus restore), visible focus
states, `prefers-reduced-motion` support. All status labels (verified / unverified /
discovered / updated / expired) render distinctly; unconfirmed deadlines always display
an explicit unconfirmed warning with the original wording.
