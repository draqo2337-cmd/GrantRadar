/**
 * Global Korea Scholarship (GKS) adapter — National Institute for
 * International Education (NIIED), Study in Korea.
 * Live reachability NOT confirmed from the build environment.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord, StudyLevel } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class GksAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "Global Korea Scholarship (GKS)",
    domain: "studyinkorea.go.kr",
    organization: "National Institute for International Education (NIIED)",
    country: "South Korea",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.studyinkorea.go.kr/en/scholarship.do",
    robotsReviewed: false, // NOT reviewed — network filtered at build time
    rateLimitPerMinute: 4,
    notes: "Live reachability NOT confirmed; fixture-tested only until operator verifies.",
  };

  /** Extract GKS announcement links with nearby deadline wording. */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();
    const blockRe =
      /<a[^>]+href="([^"]*)"[^>]*>([\s\S]{8,300}?(?:GKS|scholarship|Global Korea)[\s\S]{0,200}?)<\/a>/gi;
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
        provider: "NIIED (Study in Korea)",
        studyDestination: "South Korea",
        providerCountry: "South Korea",
        studyLevel: inferLevel(text),
        disciplines: [],
        opportunityType: "government_scholarship",
        fundingComponents: [
          { component: "tuition_coverage" },
          { component: "living_allowance" },
          { component: "accommodation" },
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
  if (/graduate|master|doctoral/.test(t)) return "masters";
  if (/undergraduate|bachelor/.test(t)) return "undergraduate";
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
    /((?:deadline|closing date|applications? close)[^<>]{0,100})/i.exec(context) ??
    /(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i.exec(context);
  return m ? m[1].trim() : null;
}
