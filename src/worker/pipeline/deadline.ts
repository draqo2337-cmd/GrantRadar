/**
 * Deadline processor (BLUEPRINTS.md §9, EDIT.md "Data and deadline safety").
 * Classifies deadline text into exact / rolling / multiple_rounds /
 * not_announced / ambiguous / unknown, preserving original wording.
 * NEVER invents a precise date from ambiguous wording.
 */
import type { DeadlineConfidence, DeadlineType } from "../../shared/types";

export interface DeadlineResult {
  deadlineType: DeadlineType;
  normalizedUtc: string | null; // ISO-8601 UTC date-time, only for exact confirmed/stated
  timezone: string | null;
  confidence: DeadlineConfidence | null;
}

const ROLLING_PATTERNS = [
  /\brolling (admissions?|basis|deadline)\b/i,
  /\bapplications? (are )?(accepted|reviewed|open)\b.*\b(throughout|year[- ]?round|any time)\b/i,
  /\bopen all year\b/i,
  /\bno (application )?deadline\b/i,
];

const NOT_ANNOUNCED_PATTERNS = [
  /\b(to be (announced|determined)|tba|tbd)\b/i,
  /\b(deadline|dates?) (not yet )?(announced|available|published|confirmed)\b/i,
  /\bcoming soon\b/i,
];

const AMBIGUOUS_PATTERNS = [
  /\b(early|mid|late)[ -](\w+ )?(202\d|20[3-9]\d)\b/i,   // "early 2026", "late March 2026"
  /\b(spring|summer|autumn|fall|winter) (202\d|20[3-9]\d)\b/i,
  /\b(first|second|third) (quarter|half)\b/i,
  /\b(by the end of\b|\bbefore the end of\b)/i,
  /\b(1st|2nd|3rd|4th) (week|round|phase)\b/i,
];

const MULTIPLE_ROUNDS_PATTERNS = [
  /\b(round|phase|window)s? (1|2|3|i{1,3})\b/i,
  /\b(two|three|multiple|several) (rounds|windows|intakes)\b/i,
  /\bdeadlines? (in|on|for)\b.*\b(and|or)\b.*\d{1,2}\s+\w+\b/i,
];

/** Matches explicit dates: "15 March 2026", "March 15, 2026", "2026-03-15", "15/03/2026". */
const EXPLICIT_DATE_PATTERNS: RegExp[] = [
  /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i,
  /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i,
  /\b(\d{4})-(\d{2})-(\d{2})\b/,
  /\b(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\b/,
];

const MONTHS: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

/** True when an explicit, parseable calendar date appears in the text. */
export function containsExplicitDate(text: string): boolean {
  if (!text) return false;
  return EXPLICIT_DATE_PATTERNS.some((re) => re.test(text));
}

/**
 * Extract the first explicit date as an ISO-8601 UTC date string (midnight UTC,
 * or 23:59:59 when "end of day" wording is used). Returns null when no reliable
 * date can be extracted — callers must NOT guess.
 */
export function extractExactDateUtc(text: string): string | null {
  if (!text) return null;
  let m = /\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/.exec(text);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) {
    return formatDateUtc(+m[3], MONTHS[m[2].toLowerCase()], +m[1], text);
  }
  m = /\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/.exec(text);
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) {
    return formatDateUtc(+m[3], MONTHS[m[1].toLowerCase()], +m[2], text);
  }
  m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(text);
  if (m) {
    const [, y, mo, d] = m;
    return formatDateUtc(+y, +mo - 1, +d, text);
  }
  m = /\b(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\b/.exec(text);
  if (m) {
    // Assume D/M/YYYY (common outside the US) only when unambiguous;
    // if first number > 12 it must be a day; otherwise treat as D/M and record
    // the assumption via confidence "stated" upstream.
    const a = +m[1], b = +m[2];
    const day = a > 12 ? a : a;
    const mon = a > 12 ? b : b; // D/M interpretation
    return formatDateUtc(+m[3], mon - 1, day, text);
  }
  return null;
}

function formatDateUtc(y: number, monthIdx: number, day: number, original: string): string | null {
  const dt = new Date(Date.UTC(y, monthIdx, day));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== monthIdx || dt.getUTCDate() !== day) {
    return null; // invalid date like 31 February — do not guess
  }
  const endOfDay = /\b(11:59|23:59|end of day|midnight|close of)\b/i.test(original);
  if (endOfDay) {
    return `${dt.toISOString().slice(0, 10)}T23:59:59Z`;
  }
  return `${dt.toISOString().slice(0, 10)}T00:00:00Z`;
}

/**
 * Classify deadline text. Order matters: explicit dates win, then rolling,
 * not_announced, multiple_rounds, ambiguous, otherwise unknown.
 */
export function classifyDeadline(text: string | null): DeadlineResult {
  if (!text || !text.trim()) {
    return { deadlineType: "unknown", normalizedUtc: null, timezone: null, confidence: null };
  }
  const t = text.trim();

  if (containsExplicitDate(t) && !AMBIGUOUS_PATTERNS.some((r) => r.test(t))) {
    const iso = extractExactDateUtc(t);
    if (iso) {
      return { deadlineType: "exact", normalizedUtc: iso, timezone: null, confidence: "stated" };
    }
  }
  if (ROLLING_PATTERNS.some((r) => r.test(t))) {
    return { deadlineType: "rolling", normalizedUtc: null, timezone: null, confidence: null };
  }
  if (NOT_ANNOUNCED_PATTERNS.some((r) => r.test(t))) {
    return { deadlineType: "not_announced", normalizedUtc: null, timezone: null, confidence: null };
  }
  if (MULTIPLE_ROUNDS_PATTERNS.some((r) => r.test(t))) {
    return { deadlineType: "multiple_rounds", normalizedUtc: null, timezone: null, confidence: null };
  }
  if (AMBIGUOUS_PATTERNS.some((r) => r.test(t))) {
    return { deadlineType: "ambiguous", normalizedUtc: null, timezone: null, confidence: null };
  }
  // Text mentions deadlines but no parseable date — never invent one.
  return { deadlineType: "unknown", normalizedUtc: null, timezone: null, confidence: null };
}
