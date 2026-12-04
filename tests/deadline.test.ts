import { describe, expect, it } from "vitest";
import { classifyDeadline, containsExplicitDate, extractExactDateUtc } from "../src/worker/pipeline/deadline";

describe("classifyDeadline", () => {
  it("classifies empty text as unknown", () => {
    expect(classifyDeadline(null).deadlineType).toBe("unknown");
    expect(classifyDeadline("").deadlineType).toBe("unknown");
    expect(classifyDeadline("   ").normalizedUtc).toBeNull();
  });

  it("classifies an exact date and normalizes to UTC without losing the original", () => {
    const r = classifyDeadline("Applications close 15 March 2026.");
    expect(r.deadlineType).toBe("exact");
    expect(r.normalizedUtc).toBe("2026-03-15T00:00:00Z");
    expect(r.confidence).toBe("stated");
  });

  it("handles US-format month-first dates", () => {
    const r = classifyDeadline("Deadline: March 15, 2026");
    expect(r.deadlineType).toBe("exact");
    expect(r.normalizedUtc).toBe("2026-03-15T00:00:00Z");
  });

  it("handles ISO dates", () => {
    const r = classifyDeadline("Submission deadline 2026-04-01");
    expect(r.deadlineType).toBe("exact");
    expect(r.normalizedUtc).toBe("2026-04-01T00:00:00Z");
  });

  it("sets end-of-day for 23:59 wording", () => {
    const r = classifyDeadline("Applications close 1 June 2026 at 23:59");
    expect(r.normalizedUtc).toBe("2026-06-01T23:59:59Z");
  });

  it("never invents dates from ambiguous seasonal wording", () => {
    const r = classifyDeadline("Expected start in autumn 2026, apply early 2026");
    expect(r.deadlineType).toBe("ambiguous");
    expect(r.normalizedUtc).toBeNull();
  });

  it("classifies rolling admissions", () => {
    expect(classifyDeadline("Rolling admissions throughout the year").deadlineType).toBe("rolling");
    expect(classifyDeadline("There is no application deadline").deadlineType).toBe("rolling");
  });

  it("classifies not-yet-announced deadlines", () => {
    expect(classifyDeadline("Deadline to be announced").deadlineType).toBe("not_announced");
    expect(classifyDeadline("dates not yet published").deadlineType).toBe("not_announced");
  });

  it("classifies multiple rounds without merging them", () => {
    expect(classifyDeadline("Applications open in two rounds: round 1 and round 2").deadlineType)
      .toBe("multiple_rounds");
  });

  it("returns unknown (never a guess) for unparseable deadline mentions", () => {
    const r = classifyDeadline("Apply before the announced cutoff");
    expect(r.deadlineType).toBe("unknown");
    expect(r.normalizedUtc).toBeNull();
  });

  it("rejects impossible calendar dates instead of guessing", () => {
    expect(extractExactDateUtc("31 February 2026")).toBeNull();
  });
});

describe("containsExplicitDate", () => {
  it("detects explicit dates", () => {
    expect(containsExplicitDate("by 15 December 2025")).toBe(true);
    expect(containsExplicitDate("deadline 2026-01-31")).toBe(true);
  });
  it("does not detect vague time references", () => {
    expect(containsExplicitDate("early next year")).toBe(false);
  });
});
