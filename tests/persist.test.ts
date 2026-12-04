/**
 * Integration test for the persistence layer against a real SQLite database
 * (same SQL dialect as D1), using better-sqlite3-free shimming via node:sqlite.
 */
import { describe, expect, it, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { persistCandidate } from "../src/worker/pipeline/persist";
import type { CandidateRecord } from "../src/shared/types";

let db: DatabaseSync;

beforeAll(async () => {
  db = new DatabaseSync(":memory:");
  const migration = readFileSync(resolve(__dirname, "../migrations/0001_init.sql"), "utf8");
  db.exec(migration);
  db.prepare(
    `INSERT INTO sources (name, domain, endpoint_url, source_type, access_method) VALUES (?, ?, ?, ?, ?)`
  ).run("Test Source", "example.org", "https://example.org/feed", "page", "public_http");
});

function d1Shim(database: DatabaseSync): D1Database {
  // Minimal D1-compatible wrapper over node:sqlite for tests.
  // Mirrors the real D1 statement API: prepare -> bind -> first/all/run.
  function isSelect(stmt: string): boolean {
    return /^\s*(SELECT|WITH)/i.test(stmt);
  }

  function makeStatement(stmt: string) {
    return {
      bind(...params: unknown[]) {
        const boundParams = params as never[];
        const executeSelect = () => {
          const rows = database.prepare(stmt).all(...boundParams) as Record<string, unknown>[];
          return { results: rows, meta: { changes: 0, last_row_id: 0 } };
        };
        const executeWrite = () => {
          const info = database.prepare(stmt).run(...boundParams);
          return {
            results: [],
            meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
          };
        };
        return {
          first: async <T>() => {
            const row = database.prepare(stmt).get(...boundParams) as T | undefined;
            return row ?? null;
          },
          all: async <T>() => {
            const rows = database.prepare(stmt).all(...boundParams) as T[];
            return { results: rows, meta: { changes: 0, last_row_id: 0 } };
          },
          run: async () => (isSelect(stmt) ? executeSelect() : executeWrite()),
        };
      },
    };
  }

  return {
    prepare: (stmt: string) => makeStatement(stmt),
    batch: async () => [],
  } as unknown as D1Database;
}

function candidate(overrides: Partial<CandidateRecord> = {}): CandidateRecord {
  return {
    externalId: "a1",
    title: "Example Scholarship 2026",
    provider: "Example Foundation",
    studyDestination: "Testland",
    providerCountry: "Testland",
    studyLevel: "masters",
    disciplines: ["biology"],
    opportunityType: "partially_funded_scholarship",
    fundingComponents: [{ component: "tuition_coverage" }],
    eligibilityRequirements: "Open to all nationals",
    nationalityRestrictions: null,
    academicRequirements: null,
    languageRequirements: "IELTS 6.5",
    requiredDocuments: ["CV"],
    deadlineType: "exact",
    deadlineOriginalText: "15 March 2026",
    deadlineNormalizedUtc: "2026-03-15T00:00:00Z",
    deadlineTimezone: null,
    deadlineConfidence: "stated",
    programStart: "September 2026",
    programDuration: "2 years",
    officialInfoUrl: "https://example.org/opp/a1",
    officialApplyUrl: "https://example.org/apply/a1",
    evidenceUrl: "https://example.org/opp/a1",
    evidenceText: "Example Scholarship 2026, closes 15 March 2026",
    ...overrides,
  };
}

describe("persistence + version history (acceptance criteria 6,7,8)", () => {
  it("creates a new record with evidence and v1 history", async () => {
    const r = await persistCandidate(d1Shim(db), 1, candidate());
    expect(r.outcome).toBe("created");
    const row = db.prepare(`SELECT * FROM opportunities WHERE id = ?`).get(r.opportunityId) as Record<string, unknown>;
    expect(row["lifecycle_status"]).toBe("verified");
    expect(row["version"]).toBe(1);
    const evidence = db.prepare(`SELECT * FROM source_evidence WHERE opportunity_id = ?`).all(r.opportunityId);
    expect(evidence.length).toBe(1);
    const versions = db.prepare(`SELECT * FROM opportunity_versions WHERE opportunity_id = ?`).all(r.opportunityId);
    expect(versions.length).toBe(1);
  });

  it("is idempotent: re-persisting identical data changes nothing", async () => {
    const unique = candidate({ externalId: "idem-1", title: "Idempotent Scholarship 2026", officialInfoUrl: "https://example.org/opp/idem-1", evidenceUrl: "https://example.org/opp/idem-1" });
    const first = await persistCandidate(d1Shim(db), 1, unique);
    const second = await persistCandidate(d1Shim(db), 1, unique);
    expect(first.outcome).toBe("created");
    expect(second.outcome).toBe("unchanged");
    const row = db.prepare(`SELECT version FROM opportunities WHERE id = ?`).get(first.opportunityId) as Record<string, unknown>;
    expect(row["version"]).toBe(1);
  });

  it("creates a new version when a meaningful field changes", async () => {
    const base = candidate({ externalId: "ver-1", title: "Versioned Scholarship 2026", officialInfoUrl: "https://example.org/opp/ver-1", evidenceUrl: "https://example.org/opp/ver-1" });
    const first = await persistCandidate(d1Shim(db), 1, base);
    const changed = { ...base, deadlineNormalizedUtc: "2026-04-20T00:00:00Z", deadlineOriginalText: "20 April 2026" };
    const second = await persistCandidate(d1Shim(db), 1, changed);
    expect(second.outcome).toBe("updated");
    expect(second.changedFields).toContain("deadline_normalized_utc");
    const row = db.prepare(`SELECT version FROM opportunities WHERE id = ?`).get(first.opportunityId) as Record<string, unknown>;
    expect(row["version"]).toBe(2);
    const versions = db.prepare(`SELECT version FROM opportunity_versions WHERE opportunity_id = ? ORDER BY version`).all(first.opportunityId) as unknown as Record<string, unknown>[];
    expect(versions.length).toBe(2);
    // Prior version preserved
    expect(versions[0]["version"]).toBe(1);
  });

  it("deduplicates records with the same fingerprint", async () => {
    const a = await persistCandidate(d1Shim(db), 1, candidate({ externalId: "dup", title: "Dedup Scholarship 2026", officialInfoUrl: "https://example.org/opp/dup", evidenceUrl: "https://example.org/opp/dup" }));
    // Different externalId but same fingerprint (URL path identity) and same
    // content → deduplicated to the same record, no change.
    const b = await persistCandidate(d1Shim(db), 1, candidate({ externalId: "dup2", title: "Dedup Scholarship 2026", officialInfoUrl: "https://example.org/opp/dup", evidenceUrl: "https://example.org/opp/dup" }));
    expect(a.outcome).toBe("created");
    expect(b.opportunityId).toBe(a.opportunityId);
    expect(b.outcome).toBe("unchanged");
  });

  it("keeps distinct providers distinct even with similar titles", async () => {
    const a = await persistCandidate(d1Shim(db), 1, candidate({ externalId: "p1", title: "Excellence Award", provider: "Foundation A", officialInfoUrl: "https://a.example/x", evidenceUrl: "https://a.example/x" }));
    const b = await persistCandidate(d1Shim(db), 1, candidate({ externalId: "p2", title: "Excellence Award", provider: "Foundation B", officialInfoUrl: "https://b.example/x", evidenceUrl: "https://b.example/x" }));
    expect(a.opportunityId).not.toBe(b.opportunityId);
  });
});
