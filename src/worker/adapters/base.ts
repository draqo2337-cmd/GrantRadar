/**
 * Base adapter: shared run() logic. Subclasses only implement parse().
 * The adapter is considered "live_tested" only after a successful run()
 * against the real endpoint (tracked in sources.adapter_status — never
 * auto-upgraded to operational without operator review).
 */
import type { Adapter, AdapterMeta, AdapterResult, FetchLike } from "./types";
import type { CandidateRecord } from "../../shared/types";

export abstract class BaseAdapter implements Adapter {
  abstract meta: AdapterMeta;
  abstract parse(body: string, sourceUrl: string): CandidateRecord[];

  async run(
    fetcher: FetchLike,
    opts?: { etag?: string | null; lastModified?: string | null }
  ): Promise<AdapterResult> {
    const fetchTime = new Date().toISOString();
    const res = await fetcher(this.meta.endpointUrl, {
      timeoutMs: 15_000,
      maxAttempts: 3,
      rateLimitPerMinute: this.meta.rateLimitPerMinute,
      etag: opts?.etag ?? null,
      lastModified: opts?.lastModified ?? null,
    });
    const changed = !res.notModified;
    let candidates: CandidateRecord[] = [];
    if (res.ok && res.body && changed) {
      try {
        candidates = this.parse(res.body, this.meta.endpointUrl);
      } catch (e) {
        return {
          candidates: [],
          fetch: {
            fetchTime,
            httpStatus: res.status,
            errorKind: "parse",
            errorDetail: e instanceof Error ? e.message : String(e),
            durationMs: res.durationMs,
            changed,
          },
        };
      }
    }
    return {
      candidates,
      fetch: {
        fetchTime,
        httpStatus: res.status,
        errorKind: res.errorKind,
        errorDetail: res.errorDetail,
        durationMs: res.durationMs,
        changed,
      },
    };
  }
}
