/**
 * Polite HTTP fetcher (EDIT.md "Engineering priorities").
 * Timeouts, bounded retries with exponential backoff + jitter,
 * per-domain concurrency caps, conditional requests, structured results.
 */

export interface FetchOptions {
  timeoutMs: number;
  maxAttempts: number;
  rateLimitPerMinute: number;
  etag?: string | null;
  lastModified?: string | null;
  userAgent?: string;
}

export interface FetchResult {
  ok: boolean;
  status: number | null;
  body: string | null;
  etag: string | null;
  lastModified: string | null;
  notModified: boolean;
  errorKind: "none" | "timeout" | "network" | "http_status";
  errorDetail: string | null;
  durationMs: number;
}

const USER_AGENT = "GrantRadar/0.1 (+https://grantradar.example; respectful academic discovery bot)";

/** Simple per-domain rate limiting using a shared in-isolate timestamps map. */
const domainLastRequest = new Map<string, number[]>();

function minIntervalMs(perMinute: number): number {
  return Math.max(250, Math.floor(60_000 / Math.max(1, perMinute)));
}

async function respectRateLimit(domain: string, perMinute: number): Promise<void> {
  const now = Date.now();
  const window = (domainLastRequest.get(domain) ?? []).filter((t) => now - t < 60_000);
  const interval = minIntervalMs(perMinute);
  const last = window.length ? window[window.length - 1] : 0;
  const wait = Math.max(0, last + interval - now);
  if (wait > 0) await sleep(Math.min(wait, 5_000)); // cap wait; next attempt will space out
  window.push(Date.now());
  domainLastRequest.set(domain, window.slice(-perMinute));
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Never call from a Worker without a per-invocation time budget. */
export async function politeFetch(url: string, opts: FetchOptions): Promise<FetchResult> {
  let host = "";
  try {
    host = new URL(url).host;
  } catch {
    return {
      ok: false, status: null, body: null, etag: null, lastModified: null,
      notModified: false, errorKind: "network", errorDetail: "invalid URL", durationMs: 0,
    };
  }

  const maxAttempts = Math.max(1, Math.min(opts.maxAttempts, 4));
  let lastErr: FetchResult | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await respectRateLimit(host, opts.rateLimitPerMinute);
    const res = await fetchOnce(url, opts);
    if (res.ok || res.notModified || res.errorKind === "http_status") return res;
    lastErr = res;
    if (attempt < maxAttempts) {
      // exponential backoff with jitter; capped so a Worker never stalls
      const base = 500 * Math.pow(2, attempt - 1);
      const jitter = Math.floor(Math.random() * 300);
      await sleep(Math.min(base + jitter, 4_000));
    }
  }
  return lastErr!;
}

async function fetchOnce(url: string, opts: FetchOptions): Promise<FetchResult> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  const headers: Record<string, string> = {
    "User-Agent": opts.userAgent ?? USER_AGENT,
    "Accept": "application/xhtml+xml, application/xml, text/html;q=0.9, */*;q=0.5",
  };
  if (opts.etag) headers["If-None-Match"] = opts.etag;
  if (opts.lastModified) headers["If-Modified-Since"] = opts.lastModified;

  try {
    const res = await fetch(url, { headers, signal: controller.signal, redirect: "follow" });
    const etag = res.headers.get("etag");
    const lastModified = res.headers.get("last-modified");

    if (res.status === 304) {
      clearTimeout(timer);
      return {
        ok: true, status: 304, body: null, etag, lastModified,
        notModified: true, errorKind: "none", errorDetail: null, durationMs: Date.now() - started,
      };
    }
    if (!res.ok) {
      clearTimeout(timer);
      return {
        ok: false, status: res.status, body: null, etag: null, lastModified: null,
        notModified: false, errorKind: "http_status",
        errorDetail: `HTTP ${res.status}`, durationMs: Date.now() - started,
      };
    }
    const body = await res.text();
    clearTimeout(timer);
    return {
      ok: true, status: res.status, body, etag, lastModified,
      notModified: false, errorKind: "none", errorDetail: null, durationMs: Date.now() - started,
    };
  } catch (e) {
    clearTimeout(timer);
    const isTimeout = e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError");
    return {
      ok: false, status: null, body: null, etag: null, lastModified: null,
      notModified: false,
      errorKind: isTimeout ? "timeout" : "network",
      errorDetail: e instanceof Error ? e.message : String(e),
      durationMs: Date.now() - started,
    };
  }
}
