/**
 * Nuffic (Dutch organisation for internationalisation in education) adapter.
 * Source: nuffic.nl/en/scholarships — official scholarships overview.
 * robots.txt reviewed 2026-12-03: User-agent: * with Disallow only on
 * internal paths (/core/, /admin/, /user/, /search* etc.). /en/scholarships
 * is permitted. Live-tested: page fetched (HTTP 200) from build environment.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord, StudyLevel } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class NufficAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "Nuffic Scholarships (Study in Holland)",
    domain: "nuffic.nl",
    organization: "Nuffic",
    country: "Netherlands",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.nuffic.nl/en/scholarships",
    robotsReviewed: true,
    rateLimitPerMinute: 6,
    notes:
      "robots.txt reviewed 2026-12-03: /en/scholarships permitted. " +
      "Live reachability confirmed (HTTP 200).",
  };

  /**
   * Extract scholarship links to /en/... detail pages with their anchor text.
   * Only link text is used as evidence — no fields are invented.
   */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();
    const blockRe = /<a[^>]+href="(\/en\/[^"]*scholarship[^"]*)"([^>]*)>([\s\S]{5,300}?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(body)) !== null && candidates.length < 30) {
      const href = absoluteUrl(m[1], sourceUrl);
      const text = stripTags(m[3]);
      if (text.length < 8 || seen.has(href)) continue;
      seen.add(href);
      const context = body.slice(Math.max(0, m.index - 300), m.index + m[0].length + 500);
      const dateText = extractDeadlineWording(context);
      const dl = classifyDeadline(dateText);
      candidates.push({
        externalId: href,
        title: text,
        provider: "Nuffic",
        studyDestination: "Netherlands",
        providerCountry: "Netherlands",
        studyLevel: inferLevel(text),
        disciplines: [],
        opportunityType: null,
        fundingComponents: [],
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

function inferLevel(text: string): StudyLevel | null {
  const t = text.toLowerCase();
  if (/phd|doctoral/.test(t)) return "phd";
  if (/master/.test(t)) return "masters";
  if (/bachelor/.test(t)) return "undergraduate";
  return null;
}

function absoluteUrl(href: string, base: string): string {
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function extractDeadlineWording(context: string): string | null {
  const m =
    /((?:deadline|applications? (?:close|open)|closing date)[^<>]{0,100})/i.exec(context) ??
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(context);
  return m ? m[1].trim() : null;
}
