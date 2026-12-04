import { describe, expect, it } from "vitest";
import {
  assignLifecycleStatus, completenessScore, evaluateClaims, isVerified,
} from "../src/worker/pipeline/verify";
import type { CandidateRecord } from "../src/shared/types";

function candidate(overrides: Partial<CandidateRecord> = {}): CandidateRecord {
  return {
    externalId: "x1",
    title: "Test Scholarship",
    provider: "Test Provider",
    studyDestination: "Testland",
    providerCountry: "Testland",
    studyLevel: "masters",
    disciplines: [],
    opportunityType: null,
    fundingComponents: [],
    eligibilityRequirements: null,
    nationalityRestrictions: null,
    academicRequirements: null,
    languageRequirements: null,
    requiredDocuments: [],
    deadlineType: "unknown",
    deadlineOriginalText: null,
    deadlineNormalizedUtc: null,
    deadlineTimezone: null,
    deadlineConfidence: null,
    programStart: null,
    programDuration: null,
    officialInfoUrl: "https://provider.example/opportunity",
    officialApplyUrl: null,
    evidenceUrl: "https://provider.example/opportunity",
    evidenceText: "Test Scholarship at Test Provider",
    ...overrides,
  };
}

describe("verification policy", () => {
  it("marks an evidence-backed record from the provider domain as verified", () => {
    expect(assignLifecycleStatus(candidate())).toBe("verified");
  });

  it("never marks records verified without an authoritative (HTTPS official) evidence URL", () => {
    expect(assignLifecycleStatus(candidate({ evidenceUrl: "http://provider.example/x" }))).not.toBe("verified");
    expect(assignLifecycleStatus(candidate({ evidenceUrl: "" }))).toBe("discovered");
  });

  it("marks extracted-but-unsupported records as unverified, not verified", () => {
    const c = candidate({ provider: "Someone Else", evidenceUrl: "https://aggregator.example/list" });
    expect(assignLifecycleStatus(c)).toBe("unverified");
  });

  it("keeps deadline unverified unless exact + confirmed", () => {
    const claims = evaluateClaims(candidate({ deadlineType: "ambiguous", deadlineNormalizedUtc: null }));
    expect(claims.deadline).toBe(false);
    const claims2 = evaluateClaims(candidate({ deadlineType: "exact", deadlineNormalizedUtc: "2026-05-01T00:00:00Z" }));
    expect(claims2.deadline).toBe(true);
  });

  it("isVerified requires existence AND provider identity", () => {
    const claims = evaluateClaims(candidate());
    expect(isVerified(claims)).toBe(true);
    const noProvider = evaluateClaims(candidate({ provider: null }));
    expect(isVerified(noProvider)).toBe(false);
  });

  it("completeness score is a supported-claim fraction", () => {
    const claims = evaluateClaims(candidate({ fundingComponents: [], deadlineType: "unknown", officialApplyUrl: null }));
    const score = completenessScore(claims);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(1);
  });
});
