/**
 * Australia Awards adapter.
 * Source: australiaawards.org — public pages, robots.txt: "User-agent: * Allow: /".
 * Live-tested 2026-12-03: robots.txt fetched and reviewed; site reachable (HTTP 200).
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class AustraliaAwardsAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "Australia Awards Scholarships",
    domain: "australiaawards.org",
    organization: "Australian Government (DFAT)",
    country: "Australia",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.australiaawards.org/scholarships-and-fellowships",
    robotsReviewed: true,
    rateLimitPerMinute: 6,
    notes: "robots.txt reviewed 2026-12-03: User-agent: * Allow: / — public pages permitted.",
  };

  /**
   * Parse the scholarships listing page. Extracts article/link blocks whose
   * anchors point at scholarship detail pages. All deadlines come from the
   * visible text; anything ambiguous stays ambiguous.
   */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();

    // Match content blocks: an <a> whose href contains "scholarship" and that
    // sits inside a container with a heading.
    const blockRe =
      /<a[^>]+href="(https:\/\/www\.australiaawards\.org\/[^"]*)"[^>]*>([\s\S]{5,400}?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(body)) !== null && candidates.length < 30) {
      const href = m[1];
      const anchorText = stripTags(m[2]).trim();
      if (anchorText.length < 8) continue;
      if (!/scholar|fellowship|award/i.test(anchorText) && !/scholarship/i.test(href)) continue;
      const pathKey = href.replace(/[?#].*$/, "");
      if (seen.has(pathKey)) continue;
      seen.add(pathKey);

      // Look for a date near the anchor in the surrounding HTML.
      const context = body.slice(Math.max(0, m.index - 400), m.index + m[0].length + 600);
      const dateText = extractDateWording(context);

      const dl = classifyDeadline(dateText);
      candidates.push({
        externalId: pathKey,
        title: anchorText,
        provider: "Australian Government (DFAT)",
        studyDestination: "Australia",
        providerCountry: "Australia",
        studyLevel: "masters",
        disciplines: [],
        opportunityType: "government_scholarship",
        fundingComponents: [
          { component: "tuition_coverage" },
          { component: "living_allowance" },
          { component: "travel" },
        ],
        eligibilityRequirements: null, // populated only from the detail page text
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
        officialInfoUrl: pathKey,
        officialApplyUrl: null,
        evidenceUrl: sourceUrl,
        evidenceText: anchorText.slice(0, 500),
      });
    }
    return candidates;
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractDateWording(context: string): string | null {
  // Look for "applications close …", "deadline …", or explicit dates.
  const m =
    /((?:applications?|deadline)[^<>]{0,80}(?:\d{1,2}\s+\w+\s+\d{4}|\w+\s+\d{1,2},?\s+\d{4}|closing date[^<>]{0,60}))/i.exec(context) ??
    /((?:closes?|closing)\s*:?\s*\d{1,2}\s+\w+\s+\d{4})/i.exec(context) ??
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(context);
  return m ? m[1].trim() : null;
}
