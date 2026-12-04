/**
 * Chevening Scholarships adapter (UK FCDO).
 * Live reachability NOT confirmed from the build environment (connection
 * filtered). Adapter must remain fixture_tested until a live check passes.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class CheveningAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "Chevening Scholarships",
    domain: "chevening.org",
    organization: "UK Foreign, Commonwealth & Development Office",
    country: "United Kingdom",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.chevening.org/scholarships/",
    robotsReviewed: false, // NOT reviewed — network filtered at build time
    rateLimitPerMinute: 4,
    notes: "Live reachability NOT confirmed; fixture-tested only until operator verifies.",
  };

  /** Extract scholarship links with surrounding deadline wording. */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();
    const blockRe =
      /<a[^>]+href="(https?:\/\/[^"]*chevening\.org[^"]*)"[^>]*>([\s\S]{10,300}?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(body)) !== null && candidates.length < 30) {
      const href = m[1];
      const text = stripTags(m[2]);
      if (text.length < 10 || seen.has(href)) continue;
      seen.add(href);
      const context = body.slice(Math.max(0, m.index - 300), m.index + m[0].length + 500);
      const dateText = extractDeadlineWording(context);
      const dl = classifyDeadline(dateText);
      candidates.push({
        externalId: href,
        title: text,
        provider: "Chevening (UK FCDO)",
        studyDestination: "United Kingdom",
        providerCountry: "United Kingdom",
        studyLevel: "masters",
        disciplines: [],
        opportunityType: "fully_funded_scholarship",
        fundingComponents: [
          { component: "tuition_coverage" },
          { component: "living_allowance" },
          { component: "travel" },
        ],
        eligibilityRequirements: null,
        nationalityRestrictions: null,
        academicRequirements: null,
        languageRequirements: null,
        requiredDocuments: [],
        deadlineType: dl.deadlineType,
        deadlineOriginalText: dateText,
        deadlineNormalizedUtc: dl.normalizedUtc,
        deadlineTimezone: dl.timezone,
        deadlineConfidence: dl.confidence,
        programStart: null,
        programDuration: null,
        officialInfoUrl: href,
        officialApplyUrl: null,
        evidenceUrl: sourceUrl,
        evidenceText: text.slice(0, 500),
      });
    }
    return candidates;
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractDeadlineWording(context: string): string | null {
  const m =
    /((?:applications?|deadline)[^<>]{0,80}(?:\d{1,2}\s+\w+\s+\d{4}|\w+\s+\d{1,2},?\s+\d{4}))/i.exec(context) ??
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(context);
  return m ? m[1].trim() : null;
}
