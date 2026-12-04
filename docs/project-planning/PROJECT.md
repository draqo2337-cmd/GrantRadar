# PROJECT.md --- GrantRadar Project Specification

## Project identity

  -----------------------------------------------------------------------
  Field                               Value
  ----------------------------------- -----------------------------------
  Name                                GrantRadar

  Tagline                             Never Miss an Opportunity.

  Product                             Autonomous scholarship and academic
                                      funding intelligence

  Initial budget                      \$0

  Primary audience                    Local and international students,
                                      researchers, academic applicants

  Operating model                     Automated discovery with minimal
                                      routine human maintenance

  Business model                      Freemium, premium-ready
  -----------------------------------------------------------------------

## 1. Problem

Scholarship information is spread across university, government, and
program websites. Deadlines and eligibility rules change, duplicate
announcements are common, and students may rely on outdated third-party
listings.

GrantRadar aims to reduce this friction by discovering opportunities
from authoritative sources, preserving evidence, tracking changes, and
helping users identify relevant opportunities.

## 2. Product promise

GrantRadar helps users answer: - What funding opportunities are
available? - Which opportunities fit my study level, destination, and
field? - What are the actual eligibility requirements? - What funding is
explicitly offered? - What is the application deadline, and how certain
is it? - Where is the official application page? - Has the opportunity
changed since I last checked?

GrantRadar does not guarantee eligibility, admission, funding, or the
accuracy of information beyond the evidence it can verify.

## 3. Scope

### MVP --- required

-   Public landing page
-   Opportunity search and filters
-   Opportunity detail pages
-   Official source links
-   Explicit verification statuses
-   Last-verified timestamp
-   Deadline classification
-   Source registry
-   At least one working end-to-end discovery pipeline
-   Persistent database
-   Duplicate detection
-   Change history
-   Scheduled discovery
-   Basic admin/source health view
-   Tests and operating documentation

### Release 1 --- after MVP

-   User registration and authentication
-   User preferences
-   Saved opportunities
-   Deterministic personalized matching
-   Upcoming deadline dashboard
-   In-app notifications
-   Email notification integration

### Later enhancements

-   Telegram bot
-   Weekly digests
-   Advanced saved searches
-   Premium feature controls
-   Payment provider integration
-   Additional countries and sources
-   Multilingual UI, including Persian
-   Optional AI-assisted extraction with evidence constraints

Do not delay a working MVP to build later enhancements.

## 4. Initial source priorities

Investigate these official providers first: - DAAD - Erasmus Mundus /
Erasmus+ - Chevening - Fulbright - MEXT - China Scholarship Council -
Global Korea Scholarship - Australia Awards - Official university
funding pages

Source selection must be based on actual access method, permission,
reliability, and testability. A named source is not considered
integrated until its adapter has been implemented and tested.

## 5. Opportunity record requirements

Each record should support: - Title - Provider - Study destination -
Provider country - Study level - Academic disciplines - Opportunity
type - Funding components - Eligibility requirements - Nationality
restrictions, if explicitly stated - Academic requirements - Language
requirements - Required documents - Deadline type and original deadline
wording - Normalized deadline, only when confirmed - Original timezone,
when known - Program start and duration, when available - Official
information URL - Official application URL - Evidence references -
Discovery timestamp - Last checked timestamp - Last verified timestamp -
Lifecycle status - Confidence or completeness metadata - Version/change
history

Missing values must remain unknown/null. Do not fill gaps with guesses.

## 6. Publication policy

-   Public pages may show discovered or unverified records only when
    clearly labeled as such and when the product policy allows it.
-   Verified records must have authoritative evidence for the claims
    represented as verified.
-   Unverified records must never carry a verified badge.
-   Unknown or ambiguous deadlines must be clearly displayed as
    unconfirmed.
-   Expired records must not be presented as currently open.
-   Meaningful changes must create a historical version.
-   Every opportunity must provide a route to its official source.

## 7. User experience requirements

The product should feel like a trustworthy academic intelligence
service: - Clean, minimalist SaaS design - Responsive desktop and mobile
layouts - Light and dark themes - Accessible contrast and keyboard
navigation - Fast page rendering - Clear labels for verified,
unverified, updated, and expired records - No fabricated statistics,
testimonials, or activity indicators

## 8. Business model

### Free

-   Browse opportunities
-   Basic search and filters
-   View details and official links
-   See status and verification information

### Premium-ready

-   Advanced matching and filters
-   Saved searches
-   Personalized notifications
-   Deadline reminders
-   Opportunity tracking
-   Exportable reports

Build feature entitlement boundaries, but do not activate paid plans or
payment processing without explicit credentials and authorization. Do
not invent prices or payment success.

## 9. Technical constraints

Preferred stack: - TypeScript - React + Vite - Tailwind CSS - Cloudflare
Pages - Cloudflare Workers - Cloudflare D1 - Cron Triggers

A different stack is acceptable only when justified by current official
documentation and free-tier suitability.

Required characteristics: - No mandatory paid AI API - No paid domain
requirement - No VPS requirement - No continuously running personal
computer - Modular, maintainable code - Database migrations - Secure
configuration - Automated tests - Export/backup strategy - Bounded and
resumable scheduled jobs

Verify current free-tier limits before selecting infrastructure. Never
silently incur charges.

## 10. Acceptance criteria

The project is not complete merely because the site renders.

A release candidate must demonstrate: 1. A permitted official source can
be fetched. 2. A real candidate opportunity can be extracted. 3.
Extracted fields are normalized without fabrication. 4. Evidence is
stored. 5. Verification status is assigned correctly. 6. Duplicate
records are handled safely. 7. Meaningful changes are preserved in
history. 8. Records are stored persistently. 9. Search and detail pages
display the correct status and source. 10. Scheduled jobs can run
without a local computer. 11. Failures are logged and isolated. 12.
Tests have been executed and results recorded. 13. Deployment is
verified if credentials and permissions allow.

Target five source adapters for the first full release, but report their
status honestly: - Implemented - Fixture-tested - Live-tested -
Operational

Do not claim five operational sources unless five have actually
completed live retrieval and processing.

## 11. Required documentation

-   `README.md`
-   `docs/ARCHITECTURE.md`
-   `docs/DATA_SOURCES.md`
-   `docs/DEPLOYMENT.md`
-   `docs/SECURITY.md`
-   `docs/OPERATIONS.md`
-   `docs/FINAL_REPORT.md`
-   `.env.example`

## 12. Out of scope

-   Submitting applications on behalf of users
-   Guaranteeing scholarship eligibility or admission
-   Collecting passports, national IDs, or application documents
-   Bypassing paywalls, logins, CAPTCHAs, or access controls
-   Scraping sites in violation of their terms
-   Publishing invented or unsupported scholarship information
-   Activating paid services without authorization

## 13. Product success principle

The most important measure is not the number of listings. It is the
number of useful, current, evidence-backed opportunities that users can
confidently evaluate.

Build trust first, then scale coverage.
