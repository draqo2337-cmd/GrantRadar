/**
 * Seed data for the sources registry — mirrors the implemented adapters.
 * Applied by `npm run db:seed:local` (or copied into a remote seed script).
 * adapter_status values follow EDIT.md: never claim operational/live_tested
 * without a verified successful live fetch.
 */
export const SEED_SOURCES = [
  {
    name: "Erasmus Mundus Joint Masters",
    domain: "ec.europa.eu",
    organization: "European Commission",
    country: "European Union",
    category: "programme",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/home",
    robots_reviewed: 1,
    rate_limit_per_minute: 6,
    adapter_status: "live_tested", // portal fetched live from build env (HTTP 200)
    notes: "Portal reachable 2026-12-03 (HTTP 200). HTML parse depends on embedded JSON state.",
  },
  {
    name: "Australia Awards Scholarships",
    domain: "australiaawards.org",
    organization: "Australian Government (DFAT)",
    country: "Australia",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.australiaawards.org/scholarships-and-fellowships",
    robots_reviewed: 1,
    rate_limit_per_minute: 6,
    adapter_status: "implemented",
    // DISCOVERED PARKED 2026-12-03: serves a GoDaddy parking lander.
    // Not an authoritative source. Keep disabled until DFAT's official
    // Australia Awards URL is confirmed by the operator.
    notes:
      "DISCOVERED PARKED 2026-12-03: australiaawards.org now serves a GoDaddy parking " +
      "lander. NOT an authoritative source. Adapter implemented; source disabled.",
  },
  {
    name: "Nuffic Scholarships (Study in Holland)",
    domain: "nuffic.nl",
    organization: "Nuffic",
    country: "Netherlands",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.nuffic.nl/en/scholarships",
    robots_reviewed: 1,
    rate_limit_per_minute: 6,
    adapter_status: "live_tested", // robots reviewed + live fetch confirmed (HTTP 200)
    notes:
      "robots.txt reviewed 2026-12-03: /en/scholarships permitted. " +
      "Live reachability confirmed (HTTP 200).",
  },
  {
    name: "DAAD Scholarship Database",
    domain: "daad.de",
    organization: "Deutscher Akademischer Austauschdienst (DAAD)",
    country: "Germany",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.daad.de/de/studieren/stipendium/datenbank/",
    robots_reviewed: 0,
    rate_limit_per_minute: 4,
    adapter_status: "fixture_tested",
    notes: "Live reachability NOT confirmed from build environment (connection filtered).",
  },
  {
    name: "Chevening Scholarships",
    domain: "chevening.org",
    organization: "UK Foreign, Commonwealth & Development Office",
    country: "United Kingdom",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.chevening.org/scholarships/",
    robots_reviewed: 0,
    rate_limit_per_minute: 4,
    adapter_status: "fixture_tested",
    notes: "Live reachability NOT confirmed from build environment (connection filtered).",
  },
  {
    name: "MEXT Scholarship (Study in Japan)",
    domain: "studyinjapan.go.jp",
    organization: "Government of Japan (MEXT)",
    country: "Japan",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.studyinjapan.go.jp/en/planning/scholarship/",
    robots_reviewed: 0,
    rate_limit_per_minute: 4,
    adapter_status: "fixture_tested",
    notes: "studyinjapan.go.jp responds (HTTP 301 observed); full live fetch not verified.",
  },
  {
    name: "Global Korea Scholarship (GKS)",
    domain: "studyinkorea.go.kr",
    organization: "National Institute for International Education (NIIED)",
    country: "South Korea",
    category: "government",
    source_type: "page",
    access_method: "public_http",
    endpoint_url: "https://www.studyinkorea.go.kr/en/scholarship.do",
    robots_reviewed: 0,
    rate_limit_per_minute: 4,
    adapter_status: "fixture_tested",
    notes: "Live reachability NOT confirmed from build environment (connection filtered).",
  },
];
