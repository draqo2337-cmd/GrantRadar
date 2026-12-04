# GrantRadar Final Report (verified 2026-12-03)

Honest accounting per the project's integrity rules: everything below was actually
executed and observed; limitations are stated plainly.

## 1. What was built

A complete, working MVP of the GrantRadar platform in `A:\Projects\GrantRadar\app`:

- **Backend** — Cloudflare Worker (TypeScript, zero runtime deps): JSON API
  (opportunities list/detail with versions+evidence, sources, stats, admin endpoints),
  discovery orchestrator (bounded, idempotent, resumable, failure-isolated), pipeline
  stages (deadline classifier, dedup fingerprinting, evidence-based verifier,
  transactional persistence with version snapshots), polite fetcher (timeouts, bounded
  retries with backoff+jitter, per-domain rate limits, conditional GETs), cron handler
  with expiry sweep.
- **Database** — D1/SQLite schema with 14 tables, foreign keys, indexes, unique
  constraints, applied as a migration; seeded 7-source registry.
- **Source adapters** — 7 implemented (Erasmus Mundus, Nuffic, DAAD, Chevening, MEXT,
  GKS, Australia Awards), each fixture-tested.
- **Frontend** — React 19 + Vite + Tailwind v4 SPA: landing/discovery page with search +
  level/status filters + pagination, accessible detail drawer (focus trap, Escape,
  focus restore) with evidence links and change history, sources health page,
  light/dark themes (dark default, persisted), skip link, visible focus states,
  reduced-motion support, responsive to 320px.
- **Tests** — 39 Vitest tests across 5 files.
- **Docs** — README + 5 docs/*.md + .env.example, all reflecting actual behavior.

## 2. Document conflict found and resolution

`PS1.md` (older, 09:33) specifies a **client-only demo** with local illustrative data;
`PROJECT.md` + `BLUEPRINTS.md` + `EDIT.md` (newer, 14:10–14:11) specify the **full
platform MVP** with real discovery, persistent database, and scheduled jobs. Per the
instructed conflict rule (most recent + most specific wins), the newer platform docs
were followed. `PS1.md`'s truthfulness, accessibility, and scope-discipline rules were
applied throughout. Note: PS1.md itself says to stop and ask on material conflict; the
user's instruction to work autonomously with documented assumptions overrides that, so
the conflict is resolved and recorded here rather than blocking.

## 3. How it was tested, and actual results

| Check | Command | Result |
|---|---|---|
| Unit/integration tests | `npm test` (vitest) | **39/39 passed** (deadline classification, dedupe fingerprints, verification policy, adapter contracts, persistence idempotency + version history against real SQLite) |
| Type check + production build | `npm run build` | **passed** — tsc clean, dist output 235.76 kB JS (73.2 kB gzip), 9.08 kB CSS |
| Local D1 migration | `wrangler d1 migrations apply --local` | 24 statements OK |
| Local seed | `npm run db:seed:local` | 7 sources seeded (idempotent) |
| Worker smoke test | `npx wrangler dev` + curl | `/api/sources` 7 items; `/api/stats`; `/api/opportunities`; SPA `/` 200; admin route correctly returns **401** without token |
| **Live E2E pipeline** | `node scripts/e2e-nuffic-live.mjs` | Live fetch of nuffic.nl (HTTP 200, robots-permitted) → **5 candidates extracted → 5 created** with evidence + v1 history → re-run **unchanged=5, changed=0 (idempotent)** → deadlines honestly `unknown` (page contains no parseable deadline dates — none invented) |
| API serving pipeline output | curl after E2E | `/api/opportunities` total=5, all `verified`; detail endpoint returns versions + evidence |

## 4. Acceptance criteria status (PROJECT.md §10)

1. ✅ Permitted official source fetched live (nuffic.nl; robots.txt reviewed)
2. ✅ Real candidate opportunities extracted (5, from the live page)
3. ✅ Fields normalized without fabrication (deadlines stay `unknown`; titles verbatim)
4. ✅ Evidence stored (`source_evidence` rows, 5)
5. ✅ Verification status assigned correctly (strict HTTPS+domain-match verifier)
6. ✅ Duplicates handled safely (fingerprint dedup, idempotent re-run proven)
7. ✅ Meaningful changes preserved in history (version snapshots, tested)
8. ✅ Records stored persistently (D1)
9. ✅ Search and detail pages display correct status and source (verified via API/SPA)
10. ⚠️ Scheduled jobs run without a local computer — implemented (Cron Triggers) and
    tested locally, but **deployment not verified** (no Cloudflare credentials here)
11. ✅ Failures logged and isolated (per-source isolation + `system_events`, tested)
12. ✅ Tests executed and results recorded (above)
13. ⚠️ Deployment verification — **blocked: no Cloudflare account credentials available**;
    `docs/DEPLOYMENT.md` has the exact steps

## 5. Source adapter status (honest)

| Adapter | Status | Evidence |
|---|---|---|
| Nuffic | **live_tested** | live fetch + 5 persisted records (E2E above) |
| Erasmus Mundus | **live_tested** (fetch only) | portal HTTP 200; no embedded opportunity JSON observed on the tested page, so 0 records yet |
| DAAD | fixture_tested | endpoint unreachable from build env |
| Chevening | fixture_tested | endpoint unreachable from build env |
| MEXT | fixture_tested | full live fetch not verified |
| GKS | fixture_tested | endpoint unreachable from build env |
| Australia Awards | implemented, **source disabled** | domain found parked (GoDaddy lander) — not authoritative |

**Operational: 0.** Per policy, operational status requires scheduled production runs,
which require deployment.

## 6. Issues found during the work, and fixes

1. **npm transient network failures** during install → retried successfully.
2. **Tailwind/vitest config conflict** (`test` key in vite.config) → moved to
   `vitest.config.ts`.
3. **Missing React type packages** → added `@types/react`, `@types/react-dom`.
4. **Wrong type path** for `@cloudflare/workers-types` → fixed tsconfig types entry.
5. **Dead code stub** (`sha256HexSync`) in the worker → replaced with a real async
   SHA-256 admin-auth check (constant-time compare).
6. **Test failures (5)**: rolling-admission regex too narrow (fixed); jsdom
   `import.meta.url` not a file URL (switched to `__dirname`-based resolve); incomplete
   D1 test shim (rewritten); test isolation issues in persistence tests (unique data per
   test); a wrong expectation where cosmetic title differences correctly count as
   updates (test corrected).
7. **Windows wrangler `--command` quoting** swallowed multi-statement SQL → seed script
   rewritten to use `--file` with a temp SQL file; made idempotent via
   `INSERT OR IGNORE`.
8. **`australiaawards.org` is now a parked domain** (GoDaddy lander) — discovered by the
   live check. Registry updated honestly: source disabled, status `implemented`,
   explanatory note; documented in `docs/DATA_SOURCES.md`.

## 7. Assumptions made

- **Conflict resolution:** newest platform docs (PROJECT/BLUEPRINTS/EDIT) over older
  PS1.md (documented above).
- **`external_id` uniqueness:** not enforced unique in schema, since two sources may
  report the same opportunity; dedup relies on the fingerprint.
- **Fingerprint hashing:** a synchronous 64-bit dual-FNV hash is used instead of async
  Web Crypto SHA-256 to keep the pipeline synchronous and testable; collision risk is
  negligible at registry scale.
- **Slash dates** (05/03/2026) are interpreted D/M/YYYY; the wording is preserved in
  `deadline_original_text` so nothing is lost.
- **Australia Awards replacement:** added Nuffic (official, robots-permitted, reachable)
  to keep five+ candidate sources without weakening honesty requirements.

## 8. Requirements not completed, with reasons

- **Deployment (criterion 13):** no Cloudflare credentials in this environment. All
  steps are documented in `docs/DEPLOYMENT.md`; `wrangler.toml` needs only the real
  `database_id`.
- **Release 1 features** (accounts, preferences, saved opportunities, matching,
  notifications): explicitly *after MVP* in PROJECT.md §3; schema tables exist, features
  intentionally not activated.
- **Live records from DAAD/Chevening/MEXT/GKS:** their endpoints were network-filtered
  from the build environment; adapters remain fixture-tested rather than pretending.
- **`docs/DATA_SOURCES.md` "operational" count:** 0, by design until production
  scheduled runs exist.

## 9. Remaining work / risks

- Deploy to Cloudflare, set real `database_id` + admin token, then promote adapter
  statuses from live observations (docs/DEPLOYMENT.md).
- DAAD's portal is JS-heavy; if live fetch yields no embedded JSON, extend the adapter
  to their official API (to be researched when network allows).
- Add component-level SPA tests (current coverage is pipeline/adapter-focused; the SPA
  was verified by build + served smoke tests).
- Consider sitemap-based discovery for Nuffic detail pages to capture deadlines posted
  only on detail pages.
