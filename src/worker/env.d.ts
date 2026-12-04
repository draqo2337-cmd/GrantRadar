/// <reference types="@cloudflare/workers-types/2023-07-01" />

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  MAX_SOURCES_PER_RUN: string;
  FETCH_TIMEOUT_MS: string;
  ADMIN_TOKEN_HASH: string;
  ENABLE_LIVE_DISCOVERY: string;
}
