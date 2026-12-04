/**
 * Discovery orchestrator (BLUEPRINTS.md §7, EDIT.md reliability rules).
 * - Bounded: at most MAX_SOURCES_PER_RUN sources per invocation.
 * - Resumable: jobs left `running` past their lock expiry are re-claimed.
 * - Idempotent: job_key = source + hour window; retry-safe.
 * - Failure isolation: one source's failure never stops the others.
 */
import { all, first, run } from "./db";
import { adapterForSource } from "./adapters/registry";
import { persistCandidate } from "./pipeline/persist";
import type { CandidateRecord } from "../shared/types";

export interface DiscoverySummary {
  jobId: number;
  sourceId: number;
  sourceName: string;
  status: "success" | "failed" | "skipped";
  candidatesFound: number;
  created: number;
  updated: number;
  unchanged: number;
  errorDetail: string | null;
}

export interface DiscoveryRunResult {
  ran: number;
  results: DiscoverySummary[];
  trigger: "cron" | "manual" | "test";
}

function nowIso(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

function hourWindow(): string {
  const d = new Date();
  return `${d.toISOString().slice(0, 13)}`;
}

/** Select due enabled sources, bounded by maxSources. */
export async function selectDueSources(db: D1Database, maxSources: number) {
  // Recover stale running jobs (lock expired > 10 min ago) first.
  await run(
    db,
    `UPDATE discovery_jobs SET status = 'failed', error_detail = 'lock expired'
     WHERE status = 'running' AND lock_expires_at < datetime('now','-10 minutes')`
  );
  // Find enabled sources without a successful job in the current hour window.
  // robots.txt must have been reviewed before a source is ever fetched (EDIT.md:
  // "Respect source terms, robots.txt"). Unreviewed sources are never selected.
  const jobKeyBase = `discovery-${hourWindow()}`;
  const due = await all<{ id: number; name: string; adapter_status: string }>(
    db,
    `SELECT s.id, s.name, s.adapter_status
     FROM sources s
     WHERE s.enabled = 1
       AND s.robots_reviewed = 1
       AND NOT EXISTS (
         SELECT 1 FROM discovery_jobs j
         WHERE j.source_id = s.id
           AND j.job_key = ?
           AND j.status = 'success'
       )
     ORDER BY
       CASE s.last_success_at WHEN NULL THEN 0 ELSE 1 END,
       s.last_check_at IS NULL DESC,
       s.id
     LIMIT ?`,
    jobKeyBase, maxSources
  );
  return due;
}

export async function runDiscovery(
  db: D1Database,
  trigger: "cron" | "manual" | "test",
  maxSources: number
): Promise<DiscoveryRunResult> {
  const sources = await selectDueSources(db, maxSources);
  const results: DiscoverySummary[] = [];
  const jobKeyBase = `discovery-${hourWindow()}`;

  for (const s of sources) {
    const jobKey = `${jobKeyBase}-source-${s.id}`;
    // Create or reuse the job row (idempotency).
    let job = await first<{ id: number; attempt: number }>(
      db,
      `SELECT id, attempt FROM discovery_jobs WHERE job_key = ?`,
      jobKey
    );
    if (!job) {
      const res = await run(
        db,
        `INSERT INTO discovery_jobs (job_key, source_id, trigger, status, attempt, locked_at, lock_expires_at, started_at)
         VALUES (?, ?, ?, 'running', 1, ?, datetime('now','+10 minutes'), ?)`,
        jobKey, s.id, trigger, nowIso(), nowIso()
      );
      job = { id: res.meta.last_row_id as number, attempt: 1 };
    } else {
      await run(
        db,
        `UPDATE discovery_jobs SET status = 'running', attempt = attempt + 1,
           locked_at = ?, lock_expires_at = datetime('now','+10 minutes'), started_at = ?
         WHERE id = ?`,
        nowIso(), nowIso(), job.id
      );
    }

    const summary = await runSingleSource(db, s.id, s.name, job.id);
    results.push(summary);
  }
  return { ran: sources.length, results, trigger };
}

async function runSingleSource(
  db: D1Database,
  sourceId: number,
  sourceName: string,
  jobId: number
): Promise<DiscoverySummary> {
  const adapter = adapterForSource(sourceName);
  if (!adapter) {
    await finishJob(db, jobId, "skipped", 0, `no adapter registered for source "${sourceName}"`);
    return {
      jobId, sourceId, sourceName, status: "skipped",
      candidatesFound: 0, created: 0, updated: 0, unchanged: 0,
      errorDetail: `no adapter registered`,
    };
  }

  const prior = await first<{ etag: string | null; last_modified: string | null; content_hash: string | null }>(
    db,
    `SELECT etag, last_modified, content_hash FROM source_checks
     WHERE source_id = ? AND ok = 1 ORDER BY created_at DESC LIMIT 1`,
    sourceId
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await adapter.run(async (url, opts) => {
    const { politeFetch } = await import("./pipeline/fetcher");
    return politeFetch(url, { ...opts, etag: prior?.etag ?? null, lastModified: prior?.last_modified ?? null });
  });

  // Record the check regardless of outcome (failure isolation).
  await run(
    db,
    `INSERT INTO source_checks (source_id, job_id, attempt, started_at, finished_at, duration_ms,
        http_status, ok, etag, last_modified, changed, items_found, error_kind, error_detail)
     VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    sourceId, jobId, result.fetch.fetchTime, nowIso(), result.fetch.durationMs,
    result.fetch.httpStatus, result.fetch.errorKind === "none" ? 1 : 0,
    null, null, result.fetch.changed, result.candidates.length,
    result.fetch.errorKind, result.fetch.errorDetail
  );

  await run(
    db,
    `UPDATE sources SET last_check_at = ?, last_status_code = ?,
        last_success_at = CASE WHEN ? THEN datetime('now') ELSE last_success_at END
     WHERE id = ?`,
    nowIso(), result.fetch.httpStatus, result.fetch.errorKind === "none" ? 1 : 0, sourceId
  );

  if (result.fetch.errorKind !== "none" && !result.fetch.changed) {
    await finishJob(db, jobId, "failed", 0, `${result.fetch.errorKind}: ${result.fetch.errorDetail}`);
    return {
      jobId, sourceId, sourceName, status: "failed",
      candidatesFound: 0, created: 0, updated: 0, unchanged: 0,
      errorDetail: `${result.fetch.errorKind}: ${result.fetch.errorDetail}`,
    };
  }

  let created = 0, updated = 0, unchanged = 0;
  const errors: string[] = [];
  for (const c of result.candidates) {
    try {
      const r = await persistCandidate(db, sourceId, c);
      if (r.outcome === "created") created++;
      else if (r.outcome === "updated") updated++;
      else unchanged++;
    } catch (e) {
      // Isolate per-record failures; keep processing the rest.
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  const jobStatus = result.fetch.errorKind === "none" ? "success" : "failed";
  const errDetail = result.fetch.errorKind !== "none"
    ? `${result.fetch.errorKind}: ${result.fetch.errorDetail}`
    : errors.length ? `${errors.length} record errors` : null;
  await finishJob(db, jobId, jobStatus, result.candidates.length, errDetail);

  if (errors.length) {
    await run(
      db,
      `INSERT INTO system_events (event_kind, severity, source_id, message, detail) VALUES (?, 'warn', ?, ?, ?)`,
      "adapter_error", sourceId, `${errors.length} record(s) failed to persist`, JSON.stringify(errors.slice(0, 20))
    );
  }

  return {
    jobId, sourceId, sourceName, status: jobStatus,
    candidatesFound: result.candidates.length,
    created, updated, unchanged,
    errorDetail: errDetail,
  };
}

async function finishJob(
  db: D1Database,
  jobId: number,
  status: "success" | "failed" | "skipped",
  items: number,
  errorDetail: string | null
) {
  await run(
    db,
    `UPDATE discovery_jobs SET status = ?, finished_at = ?, items_processed = ?, error_detail = ? WHERE id = ?`,
    status, nowIso(), items, errorDetail, jobId
  );
}

/** Expiry sweep: mark records with confirmed exact deadlines in the past as expired. */
export async function expireStaleRecords(db: D1Database): Promise<number> {
  const res = await run(
    db,
    `UPDATE opportunities
     SET lifecycle_status = 'expired', updated_at = ?
     WHERE deadline_type = 'exact'
       AND deadline_normalized_utc IS NOT NULL
       AND deadline_confidence IN ('confirmed','stated')
       AND deadline_normalized_utc < ?
       AND lifecycle_status IN ('discovered','unverified','verified','updated')`,
    nowIso(), nowIso()
  );
  return res.meta.changes ?? 0;
}

/** Convenience re-export for tests. */
export type { CandidateRecord };
