/**
 * MEXT (Japanese Government Monbukagakusho) scholarship adapter.
 * Source: studyinjapan.go.jp / MEXT scholarship pages.
 * Live reachability NOT confirmed from the build environment.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord, StudyLevel } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class MextAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "MEXT Scholarship (Study in Japan)",
    domain: "studyinjapan.go.jp",
    organization: "Government of Japan (MEXT)",
    country: "Japan",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.studyinjapan.go.jp/en/planning/scholarship/",
    robotsReviewed: false, // NOT reviewed — network filtered at build time
    rateLimitPerMinute: 4,
    notes: "Live reachability NOT confirmed; fixture-tested only until operator verifies.",
  };

  /** Extract scholarship announcement links with nearby deadline wording. */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();
    const blockRe =
      /<a[^>]+href="([^"]*(?:scholarship|application|guideline)[^"]*)"[^>]*>([\s\S]{8,300}?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = blockRe.exec(body)) !== null && candidates.length < 30) {
      const href = absoluteUrl(m[1], sourceUrl);
      const text = stripTags(m[2]);
      if (text.length < 8 || seen.has(href)) continue;
      seen.add(href);
      const context = body.slice(Math.max(0, m.index - 300), m.index + m[0].length + 500);
      const dateText = extractDeadlineWording(context);
      const dl = classifyDeadline(dateText);
      candidates.push({
        externalId: href,
        title: text,
        provider: "Government of Japan (MEXT)",
        studyDestination: "Japan",
        providerCountry: "Japan",
        studyLevel: inferLevel(text),
        disciplines: [],
        opportunityType: "government_scholarship",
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

function inferLevel(text: string): StudyLevel | null {
  const t = text.toLowerCase();
  if (/undergraduate/.test(t)) return "undergraduate";
  if (/research|graduate|master|doctoral/.test(t)) return "masters";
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
    /((?:deadline|applications? (?:must (?:be (?:received|submitted))|close)|closing date)[^<>]{0,100})/i.exec(context) ??
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(context);
  return m ? m[1].trim() : null;
}
