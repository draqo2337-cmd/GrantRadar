/** Client-side API types (mirrors src/shared/types.ts + DB rows). */

export type LifecycleStatus =
  | "discovered" | "unverified" | "verified" | "updated" | "expired" | "archived";

export interface Opportunity {
  id: number;
  title: string;
  provider: string | null;
  study_destination: string | null;
  provider_country: string | null;
  study_level: string | null;
  disciplines: string[];
  opportunity_type: string | null;
  funding_components: { component: string; detail?: string }[];
  deadline_type: string | null;
  deadline_original_text: string | null;
  deadline_normalized_utc: string | null;
  deadline_confidence: string | null;
  official_info_url: string | null;
  official_apply_url: string | null;
  lifecycle_status: LifecycleStatus;
  completeness_score: number | null;
  version: number;
  first_seen_at: string;
  last_checked_at: string | null;
  last_verified_at: string | null;
  verification?: Record<string, boolean>;
  versions?: { version: number; changed_fields: string[]; change_reason: string; created_at: string }[];
  evidence?: { evidence_url: string; observed_at: string; field_support: string[] }[];
}

export interface OpportunityPage {
  total: number;
  page: number;
  per_page: number;
  items: Opportunity[];
}

export interface SourceRow {
  id: number;
  name: string;
  domain: string;
  organization: string | null;
  country: string | null;
  category: string | null;
  source_type: string;
  access_method: string;
  enabled: number;
  robots_reviewed: number;
  last_check_at: string | null;
  last_success_at: string | null;
  last_status_code: number | null;
  adapter_status: string;
  notes: string | null;
}

export interface Stats {
  opportunities: Record<string, number>;
  total: number;
  enabled_sources: number;
  source_checks_24h: number;
}

export interface AdminJob {
  id: number;
  job_key: string;
  trigger: string;
  status: string;
  attempt: number;
  started_at: string | null;
  finished_at: string | null;
  items_processed: number | null;
  error_detail: string | null;
  source_name: string | null;
}

export interface AdminEvent {
  id: number;
  event_kind: string;
  severity: string;
  source_id: number | null;
  message: string;
  detail: string | null;
  created_at: string;
}

export interface AdminCheck {
  id: number;
  started_at: string;
  duration_ms: number | null;
  http_status: number | null;
  ok: number;
  error_kind: string;
  error_detail: string | null;
  items_found: number | null;
  source_name: string | null;
}

export async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch { /* non-JSON error body */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}
