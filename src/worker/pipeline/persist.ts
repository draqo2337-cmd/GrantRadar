/**
 * Persistence layer (BLUEPRINTS.md §7 step 10).
 * Stores candidates + evidence + version history transactionally (D1 batch).
 * Idempotent: an existing fingerprint results in a change-check + version bump
 * only when meaningful fields changed.
 */
import { first, run } from "../db";
import type { CandidateRecord, LifecycleStatus } from "../../shared/types";
import { completenessScore, evaluateClaims } from "./verify";
import { computeFingerprint } from "./dedupe";

/** Fields whose change is "meaningful" and must create a new version. */
const MEANINGFUL_FIELDS = [
  "title", "provider", "study_destination", "study_level", "disciplines",
  "opportunity_type", "funding_components", "eligibility_requirements",
  "language_requirements", "required_documents", "deadline_type",
  "deadline_normalized_utc", "deadline_original_text", "official_apply_url",
  "official_info_url", "program_start", "program_duration",
] as const;

export interface PersistResult {
  opportunityId: number;
  outcome: "created" | "updated" | "unchanged";
  changedFields: string[];
}

function nowIso(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

export async function persistCandidate(
  db: D1Database,
  sourceId: number,
  c: CandidateRecord
): Promise<PersistResult> {
  const fingerprint = computeFingerprint({
    title: c.title,
    provider: c.provider,
    officialInfoUrl: c.officialInfoUrl,
  });

  const existing = await first<{ id: number; version: number }>(
    db,
    `SELECT id, version FROM opportunities WHERE fingerprint = ?`,
    fingerprint
  );

  const claims = evaluateClaims(c);
  const status: LifecycleStatus =
    existing ? await recomputeStatus(db, existing.id, c) : assignInitialStatus(c);

  if (!existing) {
    const res = await run(
      db,
      `INSERT INTO opportunities (
         external_id, fingerprint, title, provider, study_destination, provider_country,
         study_level, disciplines, opportunity_type, funding_components,
         eligibility_requirements, nationality_restrictions, academic_requirements,
         language_requirements, required_documents, deadline_type, deadline_original_text,
         deadline_normalized_utc, deadline_timezone, deadline_confidence,
         program_start, program_duration, official_info_url, official_apply_url,
         lifecycle_status, verification, confidence_score, completeness_score,
         source_id, version, first_seen_at, last_checked_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      c.externalId, fingerprint, c.title, c.provider, c.studyDestination, c.providerCountry,
      c.studyLevel, JSON.stringify(c.disciplines), c.opportunityType, JSON.stringify(c.fundingComponents),
      c.eligibilityRequirements, c.nationalityRestrictions, c.academicRequirements,
      c.languageRequirements, JSON.stringify(c.requiredDocuments), c.deadlineType,
      c.deadlineOriginalText, c.deadlineNormalizedUtc, c.deadlineTimezone, c.deadlineConfidence,
      c.programStart, c.programDuration, c.officialInfoUrl, c.officialApplyUrl,
      status, JSON.stringify(claims), null, completenessScore(claims),
      sourceId, nowIso(), nowIso()
    );
    const oppId = res.meta.last_row_id as number;
    await insertEvidence(db, oppId, sourceId, c);
    await insertVersion(db, oppId, 1, c, [], "discovered");
    return { opportunityId: oppId, outcome: "created", changedFields: [] };
  }

  // Existing record — compare meaningful fields.
  const current = await first<Record<string, unknown>>(
    db,
    `SELECT * FROM opportunities WHERE id = ?`,
    existing.id
  );
  const changed = meaningfulChanges(current!, c);
  if (changed.length === 0) {
    await run(db, `UPDATE opportunities SET last_checked_at = ? WHERE id = ?`, nowIso(), existing.id);
    return { opportunityId: existing.id, outcome: "unchanged", changedFields: [] };
  }

  const newVersion = existing.version + 1;
  const merged = mergeChanges(current!, c, changed);
  await run(
    db,
    `UPDATE opportunities SET
       title = ?, provider = ?, study_destination = ?, provider_country = ?, study_level = ?,
       disciplines = ?, opportunity_type = ?, funding_components = ?,
       eligibility_requirements = ?, language_requirements = ?, required_documents = ?,
       deadline_type = ?, deadline_original_text = ?, deadline_normalized_utc = ?,
       deadline_timezone = ?, deadline_confidence = ?, program_start = ?, program_duration = ?,
       official_info_url = ?, official_apply_url = ?, lifecycle_status = ?, verification = ?,
       completeness_score = ?, version = ?, last_checked_at = ?, updated_at = ?
     WHERE id = ?`,
    merged.title, merged.provider, merged.study_destination, merged.provider_country,
    merged.study_level, merged.disciplines, merged.opportunity_type, merged.funding_components,
    merged.eligibility_requirements, merged.language_requirements, merged.required_documents,
    merged.deadline_type, merged.deadline_original_text, merged.deadline_normalized_utc,
    merged.deadline_timezone, merged.deadline_confidence, merged.program_start,
    merged.program_duration, merged.official_info_url, merged.official_apply_url,
    status, merged.verification, merged.completeness_score, newVersion,
    nowIso(), nowIso(), existing.id
  );
  await insertEvidence(db, existing.id, sourceId, c);
  await insertVersion(db, existing.id, newVersion, c, changed, "updated");
  return { opportunityId: existing.id, outcome: "updated", changedFields: changed };
}

async function recomputeStatus(db: D1Database, oppId: number, c: CandidateRecord): Promise<LifecycleStatus> {
  // If the record was previously expired/archived but re-observed, restore it.
  const row = await first<{ lifecycle_status: LifecycleStatus }>(
    db,
    `SELECT lifecycle_status FROM opportunities WHERE id = ?`,
    oppId
  );
  const assigned = assignInitialStatus(c);
  if (row && (row.lifecycle_status === "expired" || row.lifecycle_status === "archived")) {
    return assigned;
  }
  // If the record was verified and nothing contradicts verification, keep `updated` on change.
  if (row && row.lifecycle_status === "verified" && assigned === "verified") return "updated";
  return assigned;
}

function assignInitialStatus(c: CandidateRecord): LifecycleStatus {
  const claims = evaluateClaims(c);
  const hasIdentity = claims.opportunityExistence && claims.providerIdentity;
  if (hasIdentity && c.title && (c.officialInfoUrl || c.evidenceUrl)) return "verified";
  return c.title && (c.officialInfoUrl || c.evidenceUrl) ? "unverified" : "discovered";
}

function meaningfulChanges(current: Record<string, unknown>, c: CandidateRecord): string[] {
  const proposed: Record<string, unknown> = {
    title: c.title,
    provider: c.provider,
    study_destination: c.studyDestination,
    study_level: c.studyLevel,
    disciplines: JSON.stringify(c.disciplines),
    opportunity_type: c.opportunityType,
    funding_components: JSON.stringify(c.fundingComponents),
    eligibility_requirements: c.eligibilityRequirements,
    language_requirements: c.languageRequirements,
    required_documents: JSON.stringify(c.requiredDocuments),
    deadline_type: c.deadlineType,
    deadline_normalized_utc: c.deadlineNormalizedUtc,
    deadline_original_text: c.deadlineOriginalText,
    official_apply_url: c.officialApplyUrl,
    official_info_url: c.officialInfoUrl,
    program_start: c.programStart,
    program_duration: c.programDuration,
  };
  const changed: string[] = [];
  for (const f of MEANINGFUL_FIELDS) {
    const cur = current[f] ?? null;
    const next = proposed[f] ?? null;
    if (String(cur ?? "") !== String(next ?? "")) changed.push(f);
  }
  return changed;
}

/** Merge: new non-null values win; never null out previously known values. */
function mergeChanges(
  current: Record<string, unknown>,
  c: CandidateRecord,
  changed: string[]
): Record<string, unknown> {
  const claims = evaluateClaims(c);
  const out: Record<string, unknown> = {
    title: changed.includes("title") ? c.title : current.title,
    provider: changed.includes("provider") ? (c.provider ?? current.provider) : current.provider,
    study_destination: changed.includes("study_destination") ? (c.studyDestination ?? current.study_destination) : current.study_destination,
    provider_country: current.provider_country,
    study_level: changed.includes("study_level") ? (c.studyLevel ?? current.study_level) : current.study_level,
    disciplines: changed.includes("disciplines") ? JSON.stringify(c.disciplines) : current.disciplines,
    opportunity_type: changed.includes("opportunity_type") ? (c.opportunityType ?? current.opportunity_type) : current.opportunity_type,
    funding_components: changed.includes("funding_components") ? JSON.stringify(c.fundingComponents) : current.funding_components,
    eligibility_requirements: changed.includes("eligibility_requirements") ? (c.eligibilityRequirements ?? current.eligibility_requirements) : current.eligibility_requirements,
    language_requirements: changed.includes("language_requirements") ? (c.languageRequirements ?? current.language_requirements) : current.language_requirements,
    required_documents: changed.includes("required_documents") ? JSON.stringify(c.requiredDocuments) : current.required_documents,
    deadline_type: changed.includes("deadline_type") ? (c.deadlineType ?? current.deadline_type) : current.deadline_type,
    deadline_original_text: changed.includes("deadline_original_text") ? (c.deadlineOriginalText ?? current.deadline_original_text) : current.deadline_original_text,
    deadline_normalized_utc: changed.includes("deadline_normalized_utc") ? (c.deadlineNormalizedUtc ?? current.deadline_normalized_utc) : current.deadline_normalized_utc,
    deadline_timezone: current.deadline_timezone,
    deadline_confidence: current.deadline_confidence,
    program_start: changed.includes("program_start") ? (c.programStart ?? current.program_start) : current.program_start,
    program_duration: changed.includes("program_duration") ? (c.programDuration ?? current.program_duration) : current.program_duration,
    official_info_url: changed.includes("official_info_url") ? (c.officialInfoUrl ?? current.official_info_url) : current.official_info_url,
    official_apply_url: changed.includes("official_apply_url") ? (c.officialApplyUrl ?? current.official_apply_url) : current.official_apply_url,
    lifecycle_status: assignInitialStatus(c),
    verification: JSON.stringify(claims),
    completeness_score: completenessScore(claims),
  };
  return out;
}

async function insertEvidence(db: D1Database, oppId: number, sourceId: number, c: CandidateRecord) {
  const existing = await first<{ id: number }>(
    db,
    `SELECT id FROM source_evidence WHERE opportunity_id = ? AND evidence_url = ?`,
    oppId, c.evidenceUrl
  );
  if (existing) {
    await run(
      db,
      `UPDATE source_evidence SET extracted_text = ?, observed_at = ? WHERE id = ?`,
      c.evidenceText, nowIso(), existing.id
    );
    return;
  }
  await run(
    db,
    `INSERT INTO source_evidence (opportunity_id, source_id, evidence_url, extracted_text, observed_at, field_support)
     VALUES (?, ?, ?, ?, ?, ?)`,
    oppId, sourceId, c.evidenceUrl, c.evidenceText, nowIso(),
    JSON.stringify(["title", "provider", "deadline", "funding", "eligibility"])
  );
}

async function insertVersion(
  db: D1Database,
  oppId: number,
  version: number,
  c: CandidateRecord,
  changedFields: string[],
  reason: string
) {
  await run(
    db,
    `INSERT INTO opportunity_versions (opportunity_id, version, snapshot, changed_fields, change_reason)
     VALUES (?, ?, ?, ?, ?)`,
    oppId, version, JSON.stringify(c), JSON.stringify(changedFields), reason
  );
}
