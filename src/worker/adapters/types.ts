/**
 * Source adapter contract (EDIT.md "Source adapter requirements").
 * Every adapter declares its source, uses explicit timeout/rate limit,
 * returns normalized candidates + evidence, records fetch time/status/failures,
 * and is independently testable with fixtures (fetch is injected).
 */
import type { CandidateRecord } from "../../shared/types";
import type { FetchResult } from "../pipeline/fetcher";

export interface AdapterMeta {
  sourceName: string;
  domain: string;
  organization: string;
  country: string;
  category: string;          // government | university | programme | foundation
  sourceType: "rss" | "atom" | "api" | "sitemap" | "page";
  accessMethod: "public_http" | "api_key" | "restricted";
  endpointUrl: string;
  robotsReviewed: boolean;
  rateLimitPerMinute: number;
  notes?: string;
}

export interface AdapterFetchRecord {
  fetchTime: string;
  httpStatus: number | null;
  errorKind: string;
  errorDetail: string | null;
  durationMs: number;
  changed: boolean;
}

export interface AdapterResult {
  candidates: CandidateRecord[];
  fetch: AdapterFetchRecord;
}

/** Injected fetch function so tests can supply fixtures without network. */
export type FetchLike = (
  url: string,
  opts: { timeoutMs: number; maxAttempts: number; rateLimitPerMinute: number; etag?: string | null; lastModified?: string | null }
) => Promise<FetchResult>;

export interface Adapter {
  meta: AdapterMeta;
  /** Parse raw body into candidates. Pure and fixture-testable. */
  parse(body: string, sourceUrl: string): CandidateRecord[];
  /** Full pipeline: fetch (via provided fetcher) + parse. */
  run(fetcher: FetchLike, opts?: { etag?: string | null; lastModified?: string | null }): Promise<AdapterResult>;
}
