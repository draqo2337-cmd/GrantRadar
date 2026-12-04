# BLUEPRINTS.md --- GrantRadar Product & Technical Blueprint

**Product:** GrantRadar\
**Tagline:** Never Miss an Opportunity.\
**Category:** Scholarship and academic funding intelligence platform\
**Operating principle:** Reliable, source-backed information with
automated discovery and updates.

------------------------------------------------------------------------

## 1. Product vision

GrantRadar helps students discover relevant educational funding
opportunities and avoid missing important deadlines. It is not merely a
static scholarship directory. Its value comes from continuously
monitoring authoritative sources, tracking changes, explaining
eligibility matches, and clearly communicating the reliability and
freshness of information.

## 2. Target users

-   Undergraduate applicants
-   Master's applicants
-   PhD applicants
-   International students
-   Researchers seeking fellowships or grants
-   Students seeking exchange programs and tuition support

Initial geographic priorities: Europe, Germany, Italy, United Kingdom,
United States, Canada, China, Japan, South Korea, Australia, and other
major study destinations.

## 3. Opportunity taxonomy

Opportunity types: - Fully funded scholarships - Partially funded
scholarships - Government scholarships - University scholarships -
Tuition waivers - Research grants - Fellowships - Research
assistantships - Academic exchange programs

Study levels: - Undergraduate - Master's - PhD - Postdoctoral -
Research - Exchange - Other / unspecified

Funding components must be stored separately: - Tuition coverage -
Living allowance - Accommodation - Travel - Insurance - Research
expenses - Other stated support

Never infer that a scholarship is fully funded unless the official terms
support that classification.

## 4. System architecture

Recommended initial architecture: a lightweight modular monolith with
serverless scheduled jobs.

``` text
Official sources
      |
      v
Source registry and scheduler
      |
      v
Source adapters
(RSS / Atom / API / sitemap / permitted public pages)
      |
      v
Fetch + change detection
      |
      v
Extraction and normalization
      |
      v
Deduplication and evidence capture
      |
      v
Verification and deadline validation
      |
      v
Relational database + version history
      |
      +----------------------+
      |                      |
      v                      v
Public website          Matching engine
      |                      |
      v                      v
Search and details      User preferences
      |                      |
      +----------+-----------+
                 |
                 v
          Notification engine
          (email / Telegram / in-app)
```

Suggested stack: - Frontend: TypeScript, React, Vite, Tailwind CSS -
Hosting: Cloudflare Pages - API and scheduled processing: Cloudflare
Workers - Database: Cloudflare D1 - Scheduling: Cron Triggers

Alternative services may be selected only when justified by verified
free-tier capabilities and documented trade-offs. Do not assume free
tiers are unlimited or permanent.

## 5. Core data model

### `users`

Account identity, authentication metadata, account status, timestamps.

### `user_preferences`

Preferred countries, study levels, disciplines, funding preferences,
optional profile attributes.

### `opportunities`

Canonical opportunity record, provider, title, destination, level,
fields, funding, eligibility summary, dates, status, source references.

### `opportunity_versions`

Historical snapshots and meaningful changes to opportunity data.

### `sources`

Official source registry, domain, source type, access method, schedule,
enabled state, reliability metadata.

### `source_checks`

Fetch attempts, response status, timing, success/failure, error details.

### `source_evidence`

Evidence URL, relevant extracted text or compact evidence reference,
observed timestamp, field support, verification metadata.

### `discovery_jobs`

Scheduled and executed jobs, retry count, status, lock/idempotency
metadata.

### `saved_opportunities`

User-to-opportunity saved relationships.

### `user_matches`

Explainable match score, matched criteria, missing information,
evaluation timestamp.

### `notifications`

Notification type, recipient, related opportunity, delivery status,
idempotency key, timestamps.

### `system_events`

Operational events and structured diagnostics.

### `admin_audit_logs`

Administrative actions, actor, target, action, timestamp, safe metadata.

Use foreign keys, indexes, unique constraints, migrations, and data
validation. Avoid storing unnecessary personal data.

## 6. Opportunity lifecycle

``` text
discovered
    |
    v
unverified
    |
    +------> verified ------> updated
    |             |             |
    |             v             v
    +----------> expired <-------+
                  |
                  v
               archived
```

The diagram is conceptual: records may move between states only through
explicit, auditable transitions. A changed record should retain its
previous version. `updated` indicates a meaningful change and must not
erase whether authoritative verification exists.

Suggested rules: - `discovered`: a source item or candidate record has
been detected. - `unverified`: a candidate has been normalized but
required official evidence is incomplete. - `verified`: required claims
are supported by the authoritative provider. - `updated`: meaningful
information changed; preserve the prior version and re-evaluate
verification. - `expired`: the confirmed application period has ended or
the provider confirms closure. - `archived`: retained for history but no
longer shown as an active opportunity.

## 7. Discovery pipeline

1.  Scheduler selects due sources.
2.  Adapter fetches permitted content with timeout and rate limit.
3.  Change detector compares ETag, Last-Modified, content hash, or
    source-specific identifiers.
4.  Extractor creates candidate records.
5.  Normalizer maps fields to the canonical schema.
6.  Deduplicator checks URL, provider, title, academic year, round, and
    other signals.
7.  Evidence collector records the official source and observed claims.
8.  Verifier evaluates whether required fields are supported.
9.  Deadline processor classifies exact, rolling, multi-round,
    ambiguous, or unknown dates.
10. Persistence layer stores records and history transactionally.
11. Publisher exposes records according to status and publication
    policy.
12. Notification engine sends only eligible, non-duplicate alerts.

Jobs must be idempotent, resumable, bounded, and safe to retry.

## 8. Source strategy

Prioritize official providers and institutional sources, including: -
DAAD - Erasmus Mundus / Erasmus+ - Chevening - Fulbright - MEXT - China
Scholarship Council (CSC) - Global Korea Scholarship (GKS) - Australia
Awards - Official university scholarship and funding pages

These are candidate sources to investigate, not a claim that every
source has an accessible feed or permits automated crawling.

For each source record: - Official name and domain - Organization and
country - Source category - Access method - Terms and robots.txt
review - Rate limit and schedule - Last successful check - Adapter
implementation status - Live test evidence - Operational status

Prefer official APIs, RSS/Atom, and sitemaps. Use public page extraction
only when permitted. Never bypass access controls.

## 9. Verification and deadline model

Each important claim should be traceable to source evidence.

Verification must distinguish: - Provider identity - Opportunity
existence - Eligibility requirements - Funding details - Application
URL - Deadline

A record may have some verified fields and other unknown fields. The UI
must not imply that every field is confirmed if only part of the record
is supported.

Deadline categories: - Exact date - Rolling - Multiple rounds - Not
announced - Ambiguous / needs review - Unknown

Preserve original wording and timezone. Normalize exact confirmed
timestamps to UTC without losing the original representation. Never turn
ambiguous text into an invented date.

## 10. Matching engine

Start with deterministic rules, not an LLM dependency.

Compare: - Study level - Destination - Discipline - Nationality
eligibility, when supplied by the official source and voluntarily
provided by the user - Academic requirements, where structured and
available - Language requirements, where structured and available -
Funding preferences

Return: - Match score - Criteria matched - Criteria not matched -
Missing information - Reasons and caveats

A score is a prioritization aid, not an admission or eligibility
guarantee. Unknown requirements must not be treated as satisfied.

## 11. User experience map

### Public landing page

Clear value proposition, search entry point, verified recent
opportunities, methodology, destinations, FAQ, and sign-up.

### Discovery page

Search, filters, sorting, pagination, and clear verification/status
labels.

### Opportunity detail

Provider, destination, study level, funding components, eligibility,
requirements, deadline classification, official application link,
evidence/freshness metadata, and change history.

### User dashboard

Matches, saved opportunities, upcoming deadlines, recent updates, and
notification preferences.

### Admin dashboard

Source health, job history, failed checks, record review, verification
status, expiry, notification delivery, and audit log.

### Trust and legal pages

About, verification methodology, privacy policy, terms, and disclaimer.

## 12. Notification design

Channels: - In-app - Email - Optional Telegram

Events: - New matching verified opportunity - Meaningful change to a
saved opportunity - Confirmed upcoming deadline - Opportunity closure or
expiry - Weekly digest

Controls: - User opt-in and preferences - Unsubscribe - Idempotency
keys - Duplicate suppression - Retry with bounded backoff - Delivery
status and error logs

Do not send a confirmed-deadline reminder when the deadline is unknown
or ambiguous.

## 13. Security and privacy blueprint

-   Validate all user input.
-   Use parameterized queries.
-   Encode output and sanitize rich text.
-   Protect authentication sessions and admin routes.
-   Apply rate limits and safe CORS.
-   Apply CSRF protection where applicable.
-   Keep secrets in environment bindings.
-   Never log credentials or unnecessary personal data.
-   Treat scraped text as untrusted data.
-   Prevent scraped content from influencing system instructions or
    accessing secrets.
-   Collect only data needed for matching and notifications.
-   Provide account and data deletion/export procedures where supported.

## 14. Reliability and cost controls

-   Verify current provider free-tier limits using official
    documentation.
-   Avoid paid AI dependencies.
-   Keep jobs small and resumable.
-   Use per-domain rate limits and concurrency caps.
-   Cache responses and use conditional requests when supported.
-   Apply timeouts, bounded retries, exponential backoff, and jitter.
-   Isolate failures by source.
-   Track CPU, execution, storage, database, and notification quotas.
-   Never silently upgrade a plan or create paid usage.

## 15. Delivery milestones

1.  Environment and repository inspection.
2.  Market/source research and architecture decision.
3.  Database schema and migrations.
4.  Working end-to-end source-to-public-listing vertical slice.
5.  Additional source adapters.
6.  Verification, deadline handling, deduplication, and version history.
7.  Search, details, authentication, and user dashboard.
8.  Matching and saved opportunities.
9.  Notifications.
10. Admin and operational monitoring.
11. Automated tests, security review, and production build.
12. Deployment and production verification.
13. Documentation and final report.

Build the vertical slice before broadening feature scope.

## 16. Success criteria

A credible first release must demonstrate: - Real source retrieval from
permitted authoritative sources. - Evidence-backed opportunity
records. - Correct distinction between discovered and verified. - Safe
handling of unknown and ambiguous deadlines. - Persistent storage and
historical changes. - Functional public search and details. - Scheduled,
resumable discovery. - Tests with observed results. - Deployment
verified from the real production environment, if credentials permit.

Report source adapters separately as implemented, fixture-tested,
live-tested, and operational. Report discovered, verified, published,
and expired record counts separately.
