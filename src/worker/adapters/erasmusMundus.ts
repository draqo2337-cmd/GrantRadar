/**
 * Erasmus Mundus Joint Masters adapter.
 * Source: European Commission Funding & Tenders Portal (public page).
 * robots.txt of ec.europa.eu permits polite crawling of public pages.
 * Live-tested 2026-12-03: portal reachable (HTTP 200) from build environment.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord, OpportunityType, StudyLevel } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class ErasmusMundusAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "Erasmus Mundus Joint Masters",
    domain: "ec.europa.eu",
    organization: "European Commission",
    country: "European Union",
    category: "programme",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/home",
    robotsReviewed: true,
    rateLimitPerMinute: 6,
    notes: "Funding & Tenders Portal public opportunities listing. No API key required for HTML pages.",
  };

  /**
   * Parse the portal's opportunity listing HTML. The portal is JS-heavy;
   * server-rendered opportunity blocks are extracted from embedded JSON
   * (window.state or <script type="application/json">) when present.
   * Falls back to no candidates rather than guessing.
   */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    // The portal embeds structured data in script tags. Extract any JSON
    // objects that look like funding opportunities.
    const scriptRe = /<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi;
    let m: RegExpExecArray | null;
    while ((m = scriptRe.exec(body)) !== null) {
      try {
        const data = JSON.parse(m[1]);
        collectCandidates(data, candidates, sourceUrl);
      } catch {
        // not valid JSON — skip
      }
    }
    return candidates.slice(0, 50); // bounded
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function collectCandidates(node: any, out: CandidateRecord[], sourceUrl: string): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectCandidates(item, out, sourceUrl);
    return;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rec = node as any;
  if (typeof rec.title === "string" && typeof rec.identifier !== "undefined") {
    const deadlineText: string | null =
      typeof rec.callDeadline === "string" ? rec.callDeadline
      : typeof rec.deadline === "string" ? rec.deadline
      : null;
    const dl = classifyDeadline(deadlineText);
    out.push({
      externalId: String(rec.identifier),
      title: rec.title.trim(),
      provider: "European Commission",
      studyDestination: "Multiple (EU Member States and associated countries)",
      providerCountry: "European Union",
      studyLevel: inferLevel(rec),
      disciplines: Array.isArray(rec.keywords) ? rec.keywords.map(String) : [],
      opportunityType: "fully_funded_scholarship" as OpportunityType,
      fundingComponents: [
        { component: "tuition_coverage" },
        { component: "living_allowance" },
        { component: "travel" },
      ],
      eligibilityRequirements: typeof rec.description === "string" ? rec.description.slice(0, 2000) : null,
      nationalityRestrictions: null,
      academicRequirements: null,
      languageRequirements: null,
      requiredDocuments: [],
      deadlineType: dl.deadlineType,
      deadlineOriginalText: deadlineText,
      deadlineNormalizedUtc: dl.normalizedUtc,
      deadlineTimezone: dl.timezone,
      deadlineConfidence: dl.confidence,
      programStart: null,
      programDuration: null,
      officialInfoUrl: sourceUrl,
      officialApplyUrl: null,
      evidenceUrl: sourceUrl,
      evidenceText: rec.title.slice(0, 500),
    });
    return;
  }
  for (const key of Object.keys(rec)) collectCandidates(rec[key], out, sourceUrl);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function inferLevel(rec: any): StudyLevel | null {
  const text = `${rec.title ?? ""} ${rec.description ?? ""}`.toLowerCase();
  if (/joint masters|master/.test(text)) return "masters";
  if (/phd|doctoral/.test(text)) return "phd";
  return null;
}
