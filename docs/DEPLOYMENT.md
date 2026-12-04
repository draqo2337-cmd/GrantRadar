# GrantRadar Deployment (Cloudflare, free tier)

## Prerequisites

- A Cloudflare account (free plan is sufficient for the MVP)
- `wrangler` (already a dev dependency) authenticated via `wrangler login`
- Node.js 20.19+ (Node 24 used for the verified build)

## Steps

1. **Create the D1 database**

   ```bash
   npx wrangler d1 create grantradar-db
   ```

   Copy the returned `database_id` into `wrangler.toml`
   (replace `REPLACE_WITH_D1_DATABASE_ID`).

2. **Apply migrations remotely**

   ```bash
   npm run db:migrate:remote
   ```

3. **Seed the source registry remotely** — run the same INSERT statements from
   `src/worker/seedSources.json` against `--remote` (e.g. via
   `npx wrangler d1 execute grantradar-db --remote --file=<seed.sql>`). The local
   seed script targets `--local` only by design.

4. **Configure the admin secret**

   ```bash
   openssl rand -hex 32          # generate a token
   npx wrangler secret put ADMIN_TOKEN   # paste the token
   ```

   Then compute the SHA-256 of the token and set it as the `ADMIN_TOKEN_HASH` var in
   `wrangler.toml` (or a Worker secret). The Worker compares SHA-256(provided) with
   `ADMIN_TOKEN_HASH` in constant time. If `ADMIN_TOKEN_HASH` is empty, all admin
   routes deny access.

5. **Build and deploy**

   ```bash
   npm run build     # tsc + vite → dist/
   npm run deploy    # wrangler deploy (serves SPA + API + cron)
   ```

6. **Verify** (acceptance criterion 13)

   ```bash
   curl https://<your-worker>.workers.dev/api/stats
   curl -H "Authorization: Bearer <token>" https://<your-worker>.workers.dev/api/admin/jobs
   ```

## Free-tier notes (verify current limits before relying on them)

- **Workers free plan:** 100,000 requests/day, 10 ms CPU per invocation. The discovery
  job is bounded (`MAX_SOURCES_PER_RUN`) and sleeps are capped, keeping CPU low. If CPU
  limits are hit, reduce `MAX_SOURCES_PER_RUN` to 1–2.
- **D1 free tier:** 5 GB storage, 5 million rows read/day. The record set for a small
  registry is far below this.
- **Cron Triggers:** available on the free plan.
- No paid AI APIs, no paid domain, no VPS required. The project never silently incurs
  charges; everything above is free-tier.

## Rollback

`wrangler rollback` reverts to the previous deployment. Migrations are additive;
do not edit applied migration files — add a new migration instead.
