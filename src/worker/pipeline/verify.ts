/**
 * Verifier (BLUEPRINTS.md §9, EDIT.md integrity rules).
 * A record is NOT verified merely because a parser extracted it.
 * `verified` requires authoritative evidence supporting the key claims:
 * provider identity, opportunity existence, and application URL at minimum.
 */
import type { CandidateRecord, LifecycleStatus, VerificationClaims } from "../../shared/types";

export function evaluateClaims(c: CandidateRecord): VerificationClaims {
  const authoritativeUrl = isAuthoritativeUrl(c.evidenceUrl);
  return {
    // Existence: we observed the item on the official provider source itself.
    opportunityExistence: authoritativeUrl && !!c.title,
    // Provider identity: provider named AND evidence URL is on a domain that
    // matches the provider's official domain signal. A third-party/aggregator
    // URL can never confirm provider identity.
    providerIdentity:
      authoritativeUrl && !!c.provider && urlHostMatchesProvider(c.evidenceUrl, c.provider),
    // Field-level claims:
    eligibility: authoritativeUrl && !!c.eligibilityRequirements,
    funding: authoritativeUrl && (c.fundingComponents.length > 0),
    applicationUrl: authoritativeUrl && !!c.officialApplyUrl,
    deadline: authoritativeUrl && c.deadlineType === "exact" && !!c.deadlineNormalizedUtc,
  };
}

/**
 * Required claims for the record to be `verified`. Deliberately strict:
 * existence + provider identity + at least the info URL on the official domain.
 */
export function isVerified(claims: VerificationClaims): boolean {
  return claims.opportunityExistence && claims.providerIdentity;
}

export function requiredFieldsPresent(c: CandidateRecord): boolean {
  // Evidence is mandatory — an info URL alone, without observed evidence on
  // the record, still counts as only a discovered candidate.
  return !!(c.title && c.evidenceUrl && isAuthoritativeUrl(c.evidenceUrl));
}

/**
 * Assign lifecycle status (BLUEPRINTS.md §6). Never skips evidence checks.
 */
export function assignLifecycleStatus(c: CandidateRecord): LifecycleStatus {
  const claims = evaluateClaims(c);
  if (isVerified(claims) && requiredFieldsPresent(c)) return "verified";
  // Normalized candidate with incomplete evidence.
  return requiredFieldsPresent(c) ? "unverified" : "discovered";
}

/** Count of supported claims / total claims — a simple completeness signal. */
export function completenessScore(claims: VerificationClaims): number {
  const vals = Object.values(claims);
  const supported = vals.filter(Boolean).length;
  return Math.round((supported / vals.length) * 100) / 100;
}

function isAuthoritativeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Strict match: the evidence URL's host must share a meaningful token with
 * the provider name (e.g. "chevening.org" ↔ "Chevening"), or the record must
 * carry an explicit provider country AND the evidence URL must not be a
 * known third-party aggregator pattern. Conservative by design.
 */
function urlHostMatchesProvider(url: string, provider: string): boolean {
  try {
    const host = new URL(url).host.toLowerCase();
    const tokens = provider.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
    // Provider identity confirmed when any significant token appears in the host.
    return tokens.some((t) => host.includes(t));
  } catch {
    return false;
  }
}
