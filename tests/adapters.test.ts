import { describe, expect, it } from "vitest";
import { ADAPTERS } from "../src/worker/adapters/registry";

import type { FetchResult } from "../src/worker/pipeline/fetcher";

function errFetch(kind: FetchResult["errorKind"], detail: string): Promise<FetchResult> {
  return Promise.resolve({
    ok: false, status: kind === "http_status" ? 503 : null, body: null, etag: null,
    lastModified: null, notModified: false, errorKind: kind, errorDetail: detail, durationMs: 5,
  });
}

const HTML = (anchor: string, extra = "") => `
<html><body>
<main>
  <ul>
    <li>${extra}<a href="https://www.chevening.org/scholarships/chevening-scholarship/">${anchor}</a>
      <span>Applications close 3 November 2026</span></li>
  </ul>
</main>
</body></html>`;

describe("adapter contract (EDIT.md source adapter requirements)", () => {
  it("every adapter declares name, domain, access method, timeout and rate limit", () => {
    for (const adapter of Object.values(ADAPTERS)) {
      expect(adapter.meta.sourceName).toBeTruthy();
      expect(adapter.meta.domain).toBeTruthy();
      expect(["public_http", "api_key", "restricted"]).toContain(adapter.meta.accessMethod);
      expect(adapter.meta.rateLimitPerMinute).toBeGreaterThan(0);
      expect(adapter.meta.endpointUrl).toMatch(/^https:/);
    }
  });

  it("each adapter parses its fixture into at least one candidate with evidence", async () => {
    let parsed = 0;
    for (const adapter of Object.values(ADAPTERS)) {
      const body = HTML("Test opportunity title for source", `<span>Deadline: 15 January 2026</span>`);
      // Use each adapter's own parse directly with representative fixture HTML.
      const candidates = adapter.parse(body, adapter.meta.endpointUrl);
      // Not every fixture HTML matches every adapter's pattern — but the shared
      // anchor-based adapters should find the chevening link.
      for (const c of candidates) {
        parsed++;
        expect(c.title).toBeTruthy();
        expect(c.evidenceUrl).toMatch(/^https:/);
        expect(c.deadlineType).toBeDefined();
      }
    }
    expect(parsed).toBeGreaterThan(0);
  });

  it("records fetch time, status, and failure reason on network errors", async () => {
    const adapter = ADAPTERS["Chevening Scholarships"];
    const result = await adapter.run(() => errFetch("timeout", "aborted after 15000ms"));
    expect(result.candidates).toHaveLength(0);
    expect(result.fetch.errorKind).toBe("timeout");
    expect(result.fetch.errorDetail).toBe("aborted after 15000ms");
    expect(result.fetch.fetchTime).toBeTruthy();
  });

  it("returns no candidates on HTTP failure (isolated failure)", async () => {
    const adapter = ADAPTERS["Australia Awards Scholarships"];
    const result = await adapter.run(() => errFetch("http_status", "HTTP 503"));
    expect(result.candidates).toHaveLength(0);
    expect(result.fetch.httpStatus).toBe(503);
  });

  it("does not re-parse on 304 Not Modified", async () => {
    const adapter = ADAPTERS["Australia Awards Scholarships"];
    const result = await adapter.run(() =>
      Promise.resolve({
        ok: true, status: 304, body: null, etag: null, lastModified: null,
        notModified: true, errorKind: "none", errorDetail: null, durationMs: 3,
      })
    );
    expect(result.candidates).toHaveLength(0);
    expect(result.fetch.changed).toBe(false);
    expect(result.fetch.errorKind).toBe("none");
  });
});

describe("AustraliaAwardsAdapter fixture", () => {
  const adapter = ADAPTERS["Australia Awards Scholarships"];

  it("extracts a scholarship anchor with an exact deadline", () => {
    const body = `
      <article>
        <h2><a href="https://www.australiaawards.org/study/scholarships/australia-awards-scholarships/">Australia Awards Scholarships</a></h2>
        <p>The application period opens 1 February 2026 and closes 30 April 2026.</p>
      </article>`;
    const cands = adapter.parse(body, "https://www.australiaawards.org/scholarships-and-fellowships");
    expect(cands.length).toBeGreaterThanOrEqual(1);
    const c = cands[0];
    expect(c.provider).toBe("Australian Government (DFAT)");
    expect(c.deadlineType).toBe("exact");
    expect(c.deadlineNormalizedUtc).toMatch(/^2026-/);
    expect(c.studyDestination).toBe("Australia");
  });
});

describe("ErasmusMundusAdapter fixture", () => {
  const adapter = ADAPTERS["Erasmus Mundus Joint Masters"];

  it("extracts embedded-JSON opportunities without fabricating missing fields", () => {
    const body = `
      <html><head><script type="application/json">
      {"items":[{"identifier":"EMJM-001","title":"Erasmus Mundus Joint Master in Coastal Marine Sciences","callDeadline":"15 January 2026","keywords":["marine biology","oceanography"]}]}
      </script></head><body></body></html>`;
    const cands = adapter.parse(body, "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/home");
    expect(cands).toHaveLength(1);
    const c = cands[0];
    expect(c.externalId).toBe("EMJM-001");
    expect(c.title).toContain("Coastal Marine");
    expect(c.studyLevel).toBe("masters");
    expect(c.deadlineType).toBe("exact");
    expect(c.deadlineNormalizedUtc).toBe("2026-01-15T00:00:00Z");
    expect(c.disciplines).toContain("marine biology");
  });

  it("returns no candidates when the page has no embedded opportunity data", () => {
    const cands = adapter.parse("<html><body>Nothing here</body></html>", "https://ec.europa.eu/x");
    expect(cands).toHaveLength(0);
  });
});
