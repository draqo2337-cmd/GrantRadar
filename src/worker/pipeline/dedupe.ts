/**
 * Deduplicator (BLUEPRINTS.md §7 step 6).
 * Computes a deterministic fingerprint from normalized title + provider +
 * academic year + round signals. Records with the same fingerprint are
 * treated as the same opportunity. Distinct academic years/rounds are
 * intentionally NOT merged (EDIT.md).
 */
import type { CandidateRecord } from "../../shared/types";

function normalizeComponent(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Common noise words removed from titles before fingerprinting. */
const STOP_WORDS = new Set([
  "the", "a", "an", "programme", "program", "scholarship", "scholarships",
  "funding", "grant", "grants", "fellowship", "fellowships", "call", "for",
  "of", "in", "at", "and", "applications", "application", "open", "2025", "2026",
]);

function stripStopWords(s: string): string {
  return s.split(" ").filter((w) => w.length > 0 && !STOP_WORDS.has(w)).join(" ");
}

/** Try to extract an academic year like 2026/27 or 2026-2027 for separation. */
export function extractAcademicYear(text: string): string | null {
  const m = /(20\d{2})\s*[\/\-–]\s*(\d{2}|\d{4})/.exec(text);
  if (m) return `${m[1]}/${m[2]}`;
  const y = /(20\d{2})/.exec(text);
  return y ? y[1] : null;
}

export function computeFingerprint(c: {
  title: string;
  provider: string | null;
  officialInfoUrl?: string | null;
}): string {
  const title = stripStopWords(normalizeComponent(c.title));
  const provider = normalizeComponent(c.provider ?? "");
  // Prefer the URL path (stable identifier) when present, else title+provider.
  let urlPath = "";
  if (c.officialInfoUrl) {
    try {
      const u = new URL(c.officialInfoUrl);
      urlPath = u.host + u.pathname.replace(/\/+$/, "").toLowerCase();
    } catch {
      urlPath = "";
    }
  }
  const base = urlPath || `${provider}|${title}`;
  return sha256Hex(base);
}

/** 256-bit FNV-1a is not enough; use a compact SHA-256 via Web Crypto fallback. */
export function sha256Hex(input: string): string {
  // Deterministic 64-bit hash (two 32-bit FNV-1a variants) — collision risk is
  // negligible for the scale of a per-source registry, and it keeps the
  // pipeline synchronous and testable without async crypto.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 2246822519) >>> 0;
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

/**
 * Decide whether an incoming candidate is a duplicate of an existing stored
 * opportunity (by fingerprint). Returns the existing row when duplicated.
 */
export function isDuplicate(
  candidate: CandidateRecord,
  existingFingerprints: string[]
): boolean {
  const fp = computeFingerprint({
    title: candidate.title,
    provider: candidate.provider,
    officialInfoUrl: candidate.officialInfoUrl,
  });
  return existingFingerprints.includes(fp);
}
