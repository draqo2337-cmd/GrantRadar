/** Shared domain types (BLUEPRINTS.md §3, §5, §6, §9). */

export type StudyLevel =
  | "undergraduate"
  | "masters"
  | "phd"
  | "postdoctoral"
  | "research"
  | "exchange"
  | "other";

export type OpportunityType =
  | "fully_funded_scholarship"
  | "partially_funded_scholarship"
  | "government_scholarship"
  | "university_scholarship"
  | "tuition_waiver"
  | "research_grant"
  | "fellowship"
  | "research_assistantship"
  | "exchange_program";

export type DeadlineType =
  | "exact"
  | "rolling"
  | "multiple_rounds"
  | "not_announced"
  | "ambiguous"
  | "unknown";

export type DeadlineConfidence = "confirmed" | "stated" | "inferred";

export type LifecycleStatus =
  | "discovered"
  | "unverified"
  | "verified"
  | "updated"
  | "expired"
  | "archived";

export interface FundingComponent {
  component:
    | "tuition_coverage"
    | "living_allowance"
    | "accommodation"
    | "travel"
    | "insurance"
    | "research_expenses"
    | "other";
  detail?: string;
}

/** Candidate produced by a source adapter before persistence. */
export interface CandidateRecord {
  externalId: string | null;
  title: string;
  provider: string | null;
  studyDestination: string | null;
  providerCountry: string | null;
  studyLevel: StudyLevel | null;
  disciplines: string[];
  opportunityType: OpportunityType | null;
  fundingComponents: FundingComponent[];
  eligibilityRequirements: string | null;
  nationalityRestrictions: string | null;
  academicRequirements: string | null;
  languageRequirements: string | null;
  requiredDocuments: string[];
  deadlineType: DeadlineType;
  deadlineOriginalText: string | null;
  deadlineNormalizedUtc: string | null; // ISO-8601 UTC, only when exact & stated
  deadlineTimezone: string | null;
  deadlineConfidence: DeadlineConfidence | null;
  programStart: string | null;
  programDuration: string | null;
  officialInfoUrl: string | null;
  officialApplyUrl: string | null;
  evidenceUrl: string;
  evidenceText: string | null;
}

export interface VerificationClaims {
  providerIdentity: boolean;
  opportunityExistence: boolean;
  eligibility: boolean;
  funding: boolean;
  applicationUrl: boolean;
  deadline: boolean;
}
