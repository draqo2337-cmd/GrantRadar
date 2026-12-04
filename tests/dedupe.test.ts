import { describe, expect, it } from "vitest";
import { computeFingerprint, extractAcademicYear, sha256Hex } from "../src/worker/pipeline/dedupe";

describe("computeFingerprint", () => {
  it("is deterministic for identical inputs", () => {
    const a = computeFingerprint({ title: "Chevening Scholarships", provider: "Chevening", officialInfoUrl: null });
    const b = computeFingerprint({ title: "Chevening Scholarships", provider: "Chevening", officialInfoUrl: null });
    expect(a).toBe(b);
  });

  it("ignores case, punctuation, and stop-word noise", () => {
    const a = computeFingerprint({ title: "The Chevening Scholarship Programme", provider: "FCDO", officialInfoUrl: null });
    const b = computeFingerprint({ title: "chevening scholarship", provider: "fcdo", officialInfoUrl: null });
    expect(a).toBe(b);
  });

  it("prefers URL path so the same page is one record", () => {
    const a = computeFingerprint({ title: "Something", provider: null, officialInfoUrl: "https://x.example/a/b?ref=1" });
    const b = computeFingerprint({ title: "Different Title", provider: "Other", officialInfoUrl: "https://x.example/a/b" });
    expect(a).toBe(b);
  });

  it("keeps distinct academic years distinct (no auto-merge)", () => {
    const a = computeFingerprint({ title: "GKS 2025/26 Graduate", provider: "NIIED", officialInfoUrl: null });
    const b = computeFingerprint({ title: "GKS 2026/27 Graduate", provider: "NIIED", officialInfoUrl: null });
    // With no URL, provider+title differ → different fingerprints.
    expect(a).not.toBe(b);
  });
});

describe("extractAcademicYear", () => {
  it("extracts slash-format years", () => {
    expect(extractAcademicYear("intake 2026/27")).toBe("2026/27");
  });
  it("extracts bare years", () => {
    expect(extractAcademicYear("deadline March 2027")).toBe("2027");
  });
});

describe("sha256Hex", () => {
  it("produces stable fixed-width hex output", () => {
    const h = sha256Hex("test");
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(sha256Hex("test")).toBe(h);
    expect(sha256Hex("test2")).not.toBe(h);
  });
});
