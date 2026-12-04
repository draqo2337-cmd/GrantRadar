/**
 * DAAD (Deutscher Akademischer Austauschdienst) scholarship database adapter.
 * Source: www.daad.de — public scholarship database.
 * robots.txt not reachable from build environment at build time (network
 * filtering observed); treat as unreviewed until operator confirms. Status
 * stays at fixture_tested until a live check is possible.
 */
import { BaseAdapter } from "./base";
import type { AdapterMeta } from "./types";
import type { CandidateRecord, StudyLevel } from "../../shared/types";
import { classifyDeadline } from "../pipeline/deadline";

export class DaadAdapter extends BaseAdapter {
  meta: AdapterMeta = {
    sourceName: "DAAD Scholarship Database",
    domain: "daad.de",
    organization: "Deutscher Akademischer Austauschdienst (DAAD)",
    country: "Germany",
    category: "government",
    sourceType: "page",
    accessMethod: "public_http",
    endpointUrl: "https://www.daad.de/de/studieren/stipendium/datenbank/",
    robotsReviewed: false, // NOT reviewed — could not fetch robots.txt at build time
    rateLimitPerMinute: 4,
    notes:
      "Live reachability NOT confirmed from build environment (connection filtered). " +
      "Adapter status must remain fixture_tested until a live fetch is verified.",
  };

  /**
   * DAAD's database embeds result JSON in a Next.js/Nuxt-style payload script.
   * Extract scholarship entries from JSON payloads; fall back to anchor
   * extraction for server-rendered listing markup.
   */
  parse(body: string, sourceUrl: string): CandidateRecord[] {
    const candidates: CandidateRecord[] = [];
    const seen = new Set<string>();

    // Embedded JSON payloads: {"...":{"title":"...","link":"..."}}
    const jsonRe = /\{[^{}]*"title"\s*:\s*"[^"]{10,300}"[^{}]*"link"\s*:\s*"[^"]+"[^{}]*\}/g;
    let m: RegExpExecArray | null;
    while ((m = jsonRe.exec(body)) !== null && candidates.length < 40) {
      try {
        const obj = JSON.parse(m[0]) as Record<string, unknown>;
        const title = String(obj["title"] ?? "").trim();
        const link = String(obj["link"] ?? "");
        if (!title || !link || seen.has(link)) continue;
        seen.add(link);
        candidates.push(buildCandidate(title, absoluteUrl(link, sourceUrl), obj, sourceUrl));
      } catch {
        // Malformed payload fragment — skip.
      }
    }

    // Server-rendered anchors as fallback.
    if (candidates.length === 0) {
      const anchorRe = /<a[^>]+href="(\/[^"]*stipendium[^"]*|https:\/\/www2?\.daad\.de[^"]*)"[^>]*>([\s\S]{10,300}?)<\/a>/gi;
      while ((m = anchorRe.exec(body)) !== null && candidates.length < 40) {
        const href = absoluteUrl(m[1], sourceUrl);
        const text = stripTags(m[2]);
        if (text.length < 10 || seen.has(href)) continue;
        seen.add(href);
        candidates.push(buildCandidate(text, href, {}, sourceUrl));
      }
    }
    return candidates;
  }
}

function buildCandidate(
  title: string,
  url: string,
  obj: Record<string, unknown>,
  sourceUrl: string
): CandidateRecord {
  const deadlineText =
    typeof obj["deadline"] === "string" ? (obj["deadline"] as string) : null;
  const dl = classifyDeadline(deadlineText);
  return {
    externalId: url,
    title,
    provider: "DAAD",
    studyDestination: typeof obj["country"] === "string" ? (obj["country"] as string) : "Germany",
    providerCountry: "Germany",
    studyLevel: inferLevel(title),
    disciplines: [],
    opportunityType: null,
    fundingComponents: [],
    eligibilityRequirements: null,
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
    officialInfoUrl: url,
    officialApplyUrl: null,
    evidenceUrl: sourceUrl,
    evidenceText: title.slice(0, 500),
  };
}

function inferLevel(title: string): StudyLevel | null {
  const t = title.toLowerCase();
  if (/doktor|doctoral|phd|promotion/.test(t)) return "phd";
  if (/master/.test(t)) return "masters";
  if (/bachelor|undergraduate/.test(t)) return "undergraduate";
  if (/postdoc/.test(t)) return "postdoctoral";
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
