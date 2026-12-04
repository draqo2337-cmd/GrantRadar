# GrantRadar Operations

## Scheduled discovery

- Cron: `0 */6 * * *` (4 runs/day). Each run processes at most `MAX_SOURCES_PER_RUN`
  (default 3) due sources; the remainder are picked up next run.
- Every attempt is recorded in `source_checks` (status, duration, error kind) and
  `discovery_jobs` (idempotency key per source per hour, attempts, lock windows).
- A source that fails never blocks other sources (per-source isolation).

## Admin API

All endpoints require `Authorization: Bearer <ADMIN_TOKEN>` (whose SHA-256 must equal
`ADMIN_TOKEN_HASH`).

| Endpoint | Purpose |
|---|---|
| `GET /api/admin/jobs` | last 100 discovery jobs with status and errors |
| `GET /api/admin/checks` | last 100 source fetch checks (HTTP status, duration, items) |
| `GET /api/admin/events` | last 100 system events (adapter errors, job failures) |
| `POST /api/admin/discover` | trigger a bounded manual discovery run |
| `POST /api/admin/expire` | run the expiry sweep immediately |

## Common operations

### A source keeps failing
1. Check `/api/admin/checks` for its `error_kind`: `timeout` / `network` /
   `http_status` / `parse`.
2. Confirm the site is up and its robots.txt still permits the path. If the domain
   changed hands or parked (see `docs/DATA_SOURCES.md` — Australia Awards), **disable**
   the source: `UPDATE sources SET enabled = 0 WHERE name = '...'`.
3. Re-enable only after a verified successful fetch.

### Promote an adapter's status
`implemented → fixture_tested` when fixture tests pass;
`fixture_tested → live_tested` after a verified live fetch (record the date in notes);
`live_tested → operational` only after scheduled runs in production succeed repeatedly.
Update `sources.adapter_status` accordingly — never claim operational without evidence.

### Expiry
Records with confirmed exact deadlines in the past are expired automatically each cron
run; expired records remain visible only via the "Expired" status filter and never
carry an open-state badge.

### Backups / export
D1 supports `wrangler d1 export grantradar-db --remote --output=backup.sql`. Recommended
cadence: weekly, or before any manual SQL against production.

### Monitoring
`GET /api/stats` (public, computed from the DB) exposes record counts by lifecycle
status, enabled-source count, and 24h check volume. Alert on:
- `source_checks_24h` = 0 (scheduler not running)
- rising `failed` job counts in `/api/admin/jobs`

## Local development loop

```bash
npm run db:migrate:local && npm run db:seed:local
npx wrangler dev            # :8787
node scripts/e2e-nuffic-live.mjs   # live pipeline proof (needs network)
```
