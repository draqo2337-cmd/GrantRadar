/**
 * GrantRadar Worker entry point.
 * - Serves the built SPA from /dist via ASSETS.
 * - Serves the public API under /api/*.
 * - Runs bounded scheduled discovery via Cron Triggers.
 *
 * Security (EDIT.md / BLUEPRINTS.md §13):
 * - All DB access is parameterized (see db.ts).
 * - Admin routes require a bearer token whose SHA-256 matches ADMIN_TOKEN_HASH.
 * - Strict JSON output, safe error messages, CORS restricted to same-origin.
 */
import { Router, type RouteContext } from "./router";
import { all, first, run } from "./db";
import { runDiscovery, expireStaleRecords } from "./discovery";
import { hydrateOpportunity } from "./api-hydrate";

const json = (data: unknown, status = 200, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });

const err = (message: string, status: number) => json({ error: message }, status);

// ---------------------------------------------------------------- router
const router = new Router();

// ---- public: opportunities search + detail ----
router.get("/api/opportunities", async ({ env, url }: RouteContext) => {
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const level = url.searchParams.get("level");
  const status = url.searchParams.get("status");
  const destination = url.searchParams.get("destination");
  const deadlineBefore = url.searchParams.get("deadline_before");
  const page = Math.max(1, Math.min(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1000));
  const perPage = Math.max(1, Math.min(parseInt(url.searchParams.get("per_page") ?? "20", 10) || 20, 100));

  const where: string[] = [`lifecycle_status NOT IN ('archived')`];
  const params: unknown[] = [];

  if (status && ["discovered", "unverified", "verified", "updated", "expired"].includes(status)) {
    where.push(`lifecycle_status = ?`);
    params.push(status);
  } else {
    // Default: do not present expired records as open.
    where.push(`lifecycle_status != 'expired'`);
  }
  if (level && ["undergraduate", "masters", "phd", "postdoctoral", "research", "exchange", "other"].includes(level)) {
    where.push(`study_level = ?`);
    params.push(level);
  }
  if (destination) {
    where.push(`study_destination LIKE ?`);
    params.push(`%${destination.slice(0, 80)}%`);
  }
  if (deadlineBefore && /^\d{4}-\d{2}-\d{2}$/.test(deadlineBefore)) {
    where.push(`deadline_normalized_utc IS NOT NULL AND deadline_normalized_utc <= ?`);
    params.push(`${deadlineBefore}T23:59:59Z`);
  }
  if (q) {
    where.push(`(title LIKE ? OR provider LIKE ? OR study_destination LIKE ?)`);
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const whereSql = where.join(" AND ");
  const total = await first<{ n: number }>(
    env.DB, `SELECT COUNT(*) AS n FROM opportunities WHERE ${whereSql}`, ...params
  );
  const rows = await all(
    env.DB,
    `SELECT id, title, provider, study_destination, provider_country, study_level,
            disciplines, opportunity_type, funding_components, deadline_type,
            deadline_original_text, deadline_normalized_utc, deadline_confidence,
            official_info_url, official_apply_url, lifecycle_status, completeness_score,
            version, first_seen_at, last_checked_at, last_verified_at
     FROM opportunities WHERE ${whereSql}
     ORDER BY
       CASE WHEN deadline_normalized_utc IS NULL THEN 1 ELSE 0 END,
       deadline_normalized_utc ASC,
       last_checked_at DESC
     LIMIT ? OFFSET ?`,
    ...params, perPage, (page - 1) * perPage
  );
  return json({
    total: total?.n ?? 0,
    page,
    per_page: perPage,
    items: rows.map(hydrateOpportunity),
  });
});

router.get("/api/opportunities/:id", async ({ env, params }: RouteContext) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return err("invalid id", 400);
  const row = await first(env.DB, `SELECT * FROM opportunities WHERE id = ?`, id);
  if (!row) return err("not found", 404);
  const versions = await all(
    env.DB,
    `SELECT version, changed_fields, change_reason, created_at
     FROM opportunity_versions WHERE opportunity_id = ? ORDER BY version DESC LIMIT 50`,
    id
  );
  const evidence = await all(
    env.DB,
    `SELECT evidence_url, observed_at, field_support FROM source_evidence
     WHERE opportunity_id = ? ORDER BY observed_at DESC LIMIT 20`,
    id
  );
  return json({ ...hydrateOpportunity(row), versions, evidence });
});

// ---- public: sources registry summary (health, no secrets) ----
router.get("/api/sources", async ({ env }: RouteContext) => {
  const rows = await all(
    env.DB,
    `SELECT id, name, domain, organization, country, category, source_type,
            access_method, enabled, robots_reviewed, last_check_at, last_success_at,
            last_status_code, adapter_status, notes
     FROM sources ORDER BY id`
  );
  return json({ items: rows });
});

// ---- public: platform statistics (computed, never fabricated) ----
router.get("/api/stats", async ({ env }: RouteContext) => {
  const byStatus = await all<{ lifecycle_status: string; n: number }>(
    env.DB, `SELECT lifecycle_status, COUNT(*) AS n FROM opportunities GROUP BY lifecycle_status`
  );
  const sources = await first<{ n: number }>(env.DB, `SELECT COUNT(*) AS n FROM sources WHERE enabled = 1`);
  const checks = await first<{ n: number }>(
    env.DB, `SELECT COUNT(*) AS n FROM source_checks WHERE created_at > datetime('now','-24 hours')`
  );
  const statusCounts: Record<string, number> = {};
  for (const r of byStatus) statusCounts[r.lifecycle_status] = r.n;
  return json({
    opportunities: statusCounts,
    total: Object.values(statusCounts).reduce((a, b) => a + b, 0),
    enabled_sources: sources?.n ?? 0,
    source_checks_24h: checks?.n ?? 0,
  });
});

// ---- admin: auth + diagnostics ----
async function isAdmin(req: Request, env: Env): Promise<boolean> {
  const expected = env.ADMIN_TOKEN_HASH ?? "";
  if (!expected) return false; // no admin configured → deny
  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return false;
  const provided = await sha256Hex(m[1]);
  return safeEqualHex(expected, provided);
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

router.get("/api/admin/jobs", async ({ req, env }: RouteContext) => {
  if (!(await isAdmin(req, env))) return err("unauthorized", 401);
  const rows = await all(
    env.DB,
    `SELECT j.id, j.job_key, j.trigger, j.status, j.attempt, j.started_at, j.finished_at,
            j.items_processed, j.error_detail, s.name AS source_name
     FROM discovery_jobs j LEFT JOIN sources s ON s.id = j.source_id
     ORDER BY j.created_at DESC LIMIT 100`
  );
  return json({ items: rows });
});

router.get("/api/admin/events", async ({ req, env }: RouteContext) => {
  if (!(await isAdmin(req, env))) return err("unauthorized", 401);
  const rows = await all(
    env.DB,
    `SELECT id, event_kind, severity, source_id, message, detail, created_at
     FROM system_events ORDER BY created_at DESC LIMIT 100`
  );
  return json({ items: rows });
});

router.get("/api/admin/checks", async ({ req, env }: RouteContext) => {
  if (!(await isAdmin(req, env))) return err("unauthorized", 401);
  const rows = await all(
    env.DB,
    `SELECT c.id, c.started_at, c.duration_ms, c.http_status, c.ok, c.error_kind,
            c.error_detail, c.items_found, s.name AS source_name
     FROM source_checks c LEFT JOIN sources s ON s.id = c.source_id
     ORDER BY c.created_at DESC LIMIT 100`
  );
  return json({ items: rows });
});

// ---- admin: manual discovery trigger (rate-limited by design: bounded) ----
router.post("/api/admin/discover", async ({ req, env }: RouteContext) => {
  if (!(await isAdmin(req, env))) return err("unauthorized", 401);
  const maxSources = Math.max(1, Math.min(parseInt(env.MAX_SOURCES_PER_RUN ?? "3", 10) || 3, 10));
  const result = await runDiscovery(env.DB, "manual", maxSources);
  await run(
    env.DB,
    `INSERT INTO admin_audit_logs (actor, action, target, metadata) VALUES ('admin', 'trigger_discovery', NULL, ?)`,
    JSON.stringify({ ran: result.ran })
  );
  return json(result);
});

router.post("/api/admin/expire", async ({ req, env }: RouteContext) => {
  if (!(await isAdmin(req, env))) return err("unauthorized", 401);
  const expired = await expireStaleRecords(env.DB);
  return json({ expired });
});

// ---------------------------------------------------------------- fetch
export default {
  async fetch(request: Request, env: Env, execCtx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // CORS: same-origin only for API; no wildcard.
    if (url.pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204 });
      }
      const match = router.match(request.method, url.pathname);
      if (!match) return err("not found", 404);
      try {
        return await match.handler({ req: request, params: match.params, url, env, execCtx });
      } catch (e) {
        // Safe error handling: log details server-side, return generic message.
        console.error("api_error", url.pathname, e instanceof Error ? e.message : e);
        return err("internal error", 500);
      }
    }

    // SPA fallback to static assets.
    try {
      return await env.ASSETS.fetch(request);
    } catch {
      return new Response("Service unavailable", { status: 503 });
    }
  },

  // Cron handler: bounded, resumable discovery + expiry sweep.
  async scheduled(_event: ScheduledController, env: Env, _execCtx: ExecutionContext) {
    const maxSources = Math.max(1, Math.min(parseInt(env.MAX_SOURCES_PER_RUN ?? "3", 10) || 3, 10));
    // Live outbound discovery is opt-in: it must never run until the operator
    // sets ENABLE_LIVE_DISCOVERY=true (after robots.txt review of the sources).
    const live = env.ENABLE_LIVE_DISCOVERY === "true";
    const result = live
      ? await runDiscovery(env.DB, "cron", maxSources)
      : { ran: 0, results: [], trigger: "cron" as const };
    const expired = await expireStaleRecords(env.DB);
    console.log("cron_discovery_complete", JSON.stringify({ ran: result.ran, expired, liveDiscovery: live }));
    for (const r of result.results) {
      if (r.status === "failed") {
        await run(
          env.DB,
          `INSERT INTO system_events (event_kind, severity, source_id, message, detail) VALUES (?, 'error', ?, ?, ?)`,
          "job_failed", r.sourceId, `discovery failed for ${r.sourceName}`, r.errorDetail
        );
      }
    }
  },
};
