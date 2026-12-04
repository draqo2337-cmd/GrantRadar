/**
 * GrantRadar on Railway.
 *
 * Railway does not provide Cloudflare Workers runtime primitives (D1 bindings,
 * static asset bindings, Cron Triggers). This adapter hosts the *unchanged*
 * Worker (`src/worker/index.ts`) inside a plain Node process:
 *
 *   HTTP request  → Request  → worker.fetch(request, env, ctx)  → Response
 *   setInterval   → worker.scheduled(event, env, ctx)   (replaces Cron Triggers)
 *   SQLite file   → D1-compatible binding               (replaces D1)
 *   dist/         → ASSETS binding with SPA fallback    (replaces Workers Assets)
 *
 * Startup: open DB → apply SQL migrations → seed source registry → listen.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { accessSync, constants, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import worker from "../worker/index";
import seedSourcesJson from "../worker/seedSources.json";
import { createSqliteD1 } from "./d1-sqlite";
import { createStaticAssets } from "./static-assets";

interface SeedSource {
  name: string;
  domain: string;
  organization: string;
  country: string;
  category: string;
  source_type: string;
  access_method: string;
  endpoint_url: string;
  robots_reviewed: number;
  rate_limit_per_minute: number;
  adapter_status: string;
  notes?: string;
  enabled?: number;
}

const SEED_SOURCES = seedSourcesJson as unknown as SeedSource[];

const PORT = Number(process.env.PORT ?? 8080);
const MIGRATIONS_DIR = resolve(process.env.MIGRATIONS_DIR ?? "migrations");
const DIST_DIR = resolve(process.env.DIST_DIR ?? "dist");
const CRON_INTERVAL_MS = 6 * 60 * 60 * 1000; // matches wrangler.toml: every 6 hours
const FIRST_RUN_DELAY_MS = 20_000;

// ---------------------------------------------------------------- storage
/** Prefer the persistent volume mount; fall back to ephemeral disk only if it
 *  is not writable, and report that loudly through /healthz. */
function openDatabase(): { db: D1Database; raw: ReturnType<typeof createSqliteD1>["raw"]; path: string; storage: "persistent" | "ephemeral" } {
  const preferred = process.env.DATA_DIR ?? "/data";
  const candidates: { dir: string; storage: "persistent" | "ephemeral" }[] = [
    { dir: preferred, storage: "persistent" },
    { dir: join(process.cwd(), ".data"), storage: "ephemeral" },
  ];
  let lastError: unknown = null;
  for (const c of candidates) {
    try {
      mkdirSync(c.dir, { recursive: true });
      accessSync(c.dir, constants.W_OK);
      const path = join(c.dir, "grantradar.db");
      const { db, raw } = createSqliteD1(path);
      if (c.storage === "ephemeral") {
        console.error(`storage_warning: volume "${preferred}" is not writable; using EPHEMERAL storage at ${path} — data will NOT survive redeploys.`);
      }
      return { db, raw, path, storage: c.storage };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

// ------------------------------------------------------------- migrations
async function applyMigrations(raw: ReturnType<typeof createSqliteD1>["raw"]): Promise<string[]> {
  raw.exec(`CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)`);
  const rows = (await raw.prepare(`SELECT name FROM _migrations`).bind().all()).results as unknown as { name: string }[];
  const applied = new Set(rows.map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  const newlyApplied: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    raw.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
    await raw.prepare(`INSERT INTO _migrations (name, applied_at) VALUES (?, ?)`)
      .bind(file, new Date().toISOString()).run();
    newlyApplied.push(file);
  }
  return newlyApplied;
}

// ------------------------------------------------------------------ seed
async function seedSources(raw: ReturnType<typeof createSqliteD1>["raw"]): Promise<number> {
  let inserted = 0;
  for (const s of SEED_SOURCES) {
    const res = await raw
      .prepare(
        `INSERT OR IGNORE INTO sources (name, domain, organization, country, category, source_type,
           access_method, endpoint_url, robots_reviewed, rate_limit_per_minute, enabled, adapter_status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        s.name, s.domain, s.organization, s.country, s.category, s.source_type,
        s.access_method, s.endpoint_url, s.robots_reviewed, s.rate_limit_per_minute,
        s.enabled ?? 1, s.adapter_status, s.notes ?? null
      )
      .run();
    inserted += res.meta.changes;
  }
  return inserted;
}

// ------------------------------------------------------------------- env
const storage = openDatabase();
let applied: string[] = [];
let seeded = 0;

const env: Env = {
  DB: storage.db,
  ASSETS: createStaticAssets(DIST_DIR),
  MAX_SOURCES_PER_RUN: process.env.MAX_SOURCES_PER_RUN ?? "3",
  FETCH_TIMEOUT_MS: process.env.FETCH_TIMEOUT_MS ?? "15000",
  ADMIN_TOKEN_HASH: process.env.ADMIN_TOKEN_HASH ?? "",
  ENABLE_LIVE_DISCOVERY: process.env.ENABLE_LIVE_DISCOVERY ?? "false",
};

const execCtx = {
  waitUntil() { /* promises are awaited inline in this runtime */ },
  passThroughOnException() { /* not applicable */ },
} as unknown as ExecutionContext;

async function bootstrap(): Promise<void> {
  applied = await applyMigrations(storage.raw);
  seeded = await seedSources(storage.raw);
}

// ----------------------------------------------------------------- server
async function toRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? `localhost:${PORT}`;
  const method = (req.method ?? "GET").toUpperCase();
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const v of value) headers.append(key, v);
    else headers.append(key, value);
  }
  let body: Uint8Array | undefined;
  if (method !== "GET" && method !== "HEAD") {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    body = new Uint8Array(Buffer.concat(chunks));
  }
  return new Request(`http://${host}${req.url ?? "/"}`, {
    method,
    headers,
    body: body as unknown as BodyInit,
    duplex: body ? "half" : undefined,
  } as RequestInit);
}

async function send(res: ServerResponse, response: Response, method: string): Promise<void> {
  const headers: Record<string, string | string[]> = {};
  response.headers.forEach((value, key) => {
    const existing = headers[key];
    headers[key] = existing === undefined ? value : ([] as string[]).concat(existing, value);
  });
  res.writeHead(response.status, headers);
  const headOnly = method === "HEAD" || response.status === 204 || response.status === 304;
  res.end(headOnly ? undefined : Buffer.from(await response.arrayBuffer()));
}

async function healthPayload(): Promise<string> {
  const tables = (await storage.raw
    .prepare(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table'`)
    .bind().first()) as { n: number } | null;
  return JSON.stringify({
    ok: true,
    storage: storage.storage,
    database: "sqlite",
    tables: tables?.n ?? 0,
    migrationsApplied: applied,
    sourcesSeeded: seeded,
    liveDiscovery: env.ENABLE_LIVE_DISCOVERY === "true",
    uptimeSeconds: Math.round(process.uptime()),
  });
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(await healthPayload());
      return;
    }
    const request = await toRequest(req);
    const response = await worker.fetch(request, env, execCtx);
    await send(res, response, req.method ?? "GET");
  } catch (e) {
    console.error("request_error", req.method, req.url, e instanceof Error ? e.message : e);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "internal error" }));
  }
});

bootstrap()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`grantradar listening on :${PORT} (storage=${storage.storage}, migrations=${applied.join(",") || "none"}, sourcesSeeded=${seeded})`);
    });
  })
  .catch((e) => {
    console.error("startup_failed", e instanceof Error ? e.message : e);
    process.exit(1);
  });

// ------------------------------------------------------------- scheduler
let running = false;
async function runScheduled(): Promise<void> {
  if (running) return; // never overlap runs
  running = true;
  try {
    await worker.scheduled({} as ScheduledController, env, execCtx);
  } catch (e) {
    console.error("scheduled_error", e instanceof Error ? e.message : e);
  } finally {
    running = false;
  }
}
setTimeout(() => void runScheduled(), FIRST_RUN_DELAY_MS);
setInterval(() => void runScheduled(), CRON_INTERVAL_MS);

function shutdown(signal: string) {
  console.log(`received ${signal}, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
