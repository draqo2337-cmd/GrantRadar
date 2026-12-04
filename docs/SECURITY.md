# GrantRadar Security

## Threat model

External surfaces: (1) scraped third-party web content, (2) public API consumers,
(3) admin API users, (4) stored user data (Release 1).

## Controls implemented

### Input handling
- **Scraped content is data, never instructions.** Adapter output is parsed into typed
  fields; no scraped text is executed, eval'd, or injected into markup. The SPA renders
  scraped text as React text nodes (React escapes by default; no
  `dangerouslySetInnerHTML` anywhere).
- **API input validation:** query params are length-capped and whitelisted
  (`level`, `status` checked against enum lists; `deadline_before` must match
  `YYYY-MM-DD`; page/per_page clamped); ids must be positive integers.

### Injection
- **100% parameterized queries.** Every D1 statement in `db.ts` and all call sites uses
  `.bind(...)` placeholders — no string-concatenated SQL anywhere in the codebase.

### Output
- JSON API responses with `Content-Type: application/json; charset=utf-8`,
  `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- Generic error messages to clients ("internal error"); detailed errors go to server
  logs and `system_events` only.

### Authentication & admin
- Admin routes require `Authorization: Bearer <token>`; the token's SHA-256 is compared
  to `ADMIN_TOKEN_HASH` with a constant-time comparison. Empty hash ⇒ deny all.
- Admin actions are recorded in `admin_audit_logs`.

### CORS / method safety
- API is same-origin by deployment (Worker serves both SPA and API); no wildcard CORS.
- Only registered routes respond; everything else 404. OPTIONS returns 204 without
  granting cross-origin access.

### Scraping etiquette & legality
- robots.txt reviewed per source (recorded in `sources.robots_reviewed`).
- No bypassing of paywalls, logins, or CAPTCHAs; public pages only.
- Timeouts, bounded retries with backoff+jitter, per-domain rate limits.
- The Australia Awards source was **disabled** after being found parked — evidence that
  registry honesty is enforced, not just documented.

### Data minimization
- No personal data is collected in the MVP. Release 1 schema stores only email +
  password hash; no passports, national IDs, or application documents — prohibited by
  project policy.
- Secrets never appear in code, logs, or the repository; `.env.example` documents
  variable names only.

## Known limitations
- Rate limiting of *inbound* public API traffic relies on Cloudflare's platform; an
  application-level limiter can be added if abuse is observed.
- Admin token hash in `wrangler.toml` vars is visible to account members — prefer a
  Worker secret for the hash in production.
