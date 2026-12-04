# GrantRadar Data Sources

Status values follow the project policy (`EDIT.md`): `implemented → fixture_tested →
live_tested → operational`. A source is **operational only after real scheduled
retrieval in production** — none are operational yet because the project has not been
deployed with credentials.

## Current registry (verified 2026-12-03 from the build environment)

| Source | Domain | Access | robots.txt | Adapter status | Enabled |
|---|---|---|---|---|---|
| Erasmus Mundus Joint Masters | ec.europa.eu | public page | n/a (portal) | **live_tested** — portal fetched (HTTP 200) | yes |
| Nuffic Scholarships (Study in Holland) | nuffic.nl | public page | reviewed: `/en/scholarships` permitted | **live_tested** — page fetched (HTTP 200); **5 real opportunities extracted and persisted in the verified E2E run** | yes |
| DAAD Scholarship Database | daad.de | public page | **not reviewed** — unreachable from build env | fixture_tested | yes |
| Chevening Scholarships | chevening.org | public page | **not reviewed** — unreachable from build env | fixture_tested | yes |
| MEXT Scholarship (Study in Japan) | studyinjapan.go.jp | public page | **not reviewed** | fixture_tested | yes |
| Global Korea Scholarship (GKS) | studyinkorea.go.kr | public page | **not reviewed** | fixture_tested | yes |
| Australia Awards Scholarships | australiaawards.org | public page | robots.txt exists | **implemented (DISABLED)** | **no** |

## The Australia Awards finding (important)

On 2026-12-03 a live check showed `australiaawards.org` serving a **GoDaddy domain-parking
lander** (`window._trfd.push({ap:"parking"})`, JS redirect to `/lander`, sitemap contains
only `/lander`). The domain is no longer the official program site. The adapter is kept
(implemented, fixture-tested) but the source is **disabled in the registry** so the
scheduler will never fetch it. Before re-enabling, the operator must confirm the current
official Australia Awards URL (DFAT-managed) and re-review its robots.txt.

## Network environment caveat

The build environment's network filtered several domains (`daad.de`, `chevening.org`,
`studyinjapan.go.jp` root, `studyinkorea.go.kr`, `dfat.gov.au`). "fixture_tested" means
the adapter logic passes against realistic fixtures but **no live fetch has succeeded
from this environment** — it does not imply the sites are down. The operator should run
`node scripts/e2e-nuffic-live.mjs` (adapted per source) from an unrestricted network and
promote statuses only on real success.

## robots.txt policy

- Every adapter declares `robotsReviewed` honestly; `false` means not reviewed.
- Only permitted public pages are fetched. No paywall/login/CAPTCHA bypassing, ever.
- Rate limits default to 4–6 requests/minute per domain with per-domain spacing.
- Conditional requests (ETag / If-Modified-Since) are used to avoid re-downloading
  unchanged content.

## Adding a source

1. Verify reachability and read its robots.txt; record the review date.
2. Implement an adapter extending `BaseAdapter` (declare meta; implement `parse`).
3. Add fixture tests in `tests/adapters.test.ts` style.
4. Register in `adapters/registry.ts` and seed the row in `src/worker/seedSources.json`.
5. Run a live check; only then raise the status above `fixture_tested`.
