-- GrantRadar initial schema (BLUEPRINTS.md §5)
-- All tables, foreign keys, indexes, and unique constraints for the MVP.

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------
-- users / user_preferences (Release 1 — schema now, features later)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled','deleted')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  countries TEXT,             -- JSON array
  study_levels TEXT,          -- JSON array
  disciplines TEXT,           -- JSON array
  funding_preferences TEXT,   -- JSON array
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ---------------------------------------------------------------
-- sources registry
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  organization TEXT,
  country TEXT,
  category TEXT,                 -- e.g. government | university | programme | aggregator
  source_type TEXT NOT NULL,     -- rss | atom | api | sitemap | page
  access_method TEXT NOT NULL,   -- public_http | api_key | restricted
  endpoint_url TEXT NOT NULL,
  schedule_cron TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  robots_reviewed INTEGER NOT NULL DEFAULT 0,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 10,
  last_check_at TEXT,
  last_success_at TEXT,
  last_status_code INTEGER,
  adapter_status TEXT NOT NULL DEFAULT 'implemented'
    CHECK (adapter_status IN ('implemented','fixture_tested','live_tested','operational')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS source_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  job_id INTEGER,
  attempt INTEGER NOT NULL DEFAULT 1,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  duration_ms INTEGER,
  http_status INTEGER,
  ok INTEGER NOT NULL DEFAULT 0,
  etag TEXT,
  last_modified TEXT,
  content_hash TEXT,
  changed INTEGER,             -- 1 if content changed since previous check
  items_found INTEGER,
  error_kind TEXT,             -- timeout | network | http_status | parse | storage | none
  error_detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_source_checks_source ON source_checks(source_id, created_at DESC);

-- ---------------------------------------------------------------
-- opportunities + version history
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opportunities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  external_id TEXT,             -- adapter-provided stable id (URL hash, programme code…)
  fingerprint TEXT NOT NULL UNIQUE,  -- dedup key: normalized(title|provider|year|round)
  title TEXT NOT NULL,
  provider TEXT,
  study_destination TEXT,        -- where you study
  provider_country TEXT,         -- who funds it
  study_level TEXT CHECK (study_level IS NULL OR study_level IN
    ('undergraduate','masters','phd','postdoctoral','research','exchange','other')),
  disciplines TEXT,              -- JSON array
  opportunity_type TEXT CHECK (opportunity_type IS NULL OR opportunity_type IN
    ('fully_funded_scholarship','partially_funded_scholarship','government_scholarship',
     'university_scholarship','tuition_waiver','research_grant','fellowship',
     'research_assistantship','exchange_program')),
  funding_components TEXT,       -- JSON array of {component, detail}
  eligibility_requirements TEXT,
  nationality_restrictions TEXT,
  academic_requirements TEXT,
  language_requirements TEXT,
  required_documents TEXT,       -- JSON array
  deadline_type TEXT CHECK (deadline_type IS NULL OR deadline_type IN
    ('exact','rolling','multiple_rounds','not_announced','ambiguous','unknown')),
  deadline_original_text TEXT,
  deadline_normalized_utc TEXT,
  deadline_timezone TEXT,
  deadline_confidence TEXT CHECK (deadline_confidence IS NULL OR deadline_confidence IN
    ('confirmed','stated','inferred')),
  program_start TEXT,
  program_duration TEXT,
  official_info_url TEXT,
  official_apply_url TEXT,
  lifecycle_status TEXT NOT NULL DEFAULT 'discovered'
    CHECK (lifecycle_status IN ('discovered','unverified','verified','updated','expired','archived')),
  verification JSON DEFAULT '{}',
  confidence_score REAL,
  completeness_score REAL,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  version INTEGER NOT NULL DEFAULT 1,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_checked_at TEXT,
  last_verified_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_opp_status ON opportunities(lifecycle_status);
CREATE INDEX IF NOT EXISTS idx_opp_deadline ON opportunities(deadline_normalized_utc);
CREATE INDEX IF NOT EXISTS idx_opp_level ON opportunities(study_level);
CREATE INDEX IF NOT EXISTS idx_opp_destination ON opportunities(study_destination);

CREATE TABLE IF NOT EXISTS opportunity_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot TEXT NOT NULL,        -- full JSON snapshot of the record at that version
  changed_fields TEXT,           -- JSON array of changed field names
  change_reason TEXT,            -- discovered | updated | expired | recheck
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (opportunity_id, version)
);

CREATE INDEX IF NOT EXISTS idx_versions_opp ON opportunity_versions(opportunity_id, version DESC);

-- ---------------------------------------------------------------
-- evidence
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS source_evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  evidence_url TEXT NOT NULL,
  extracted_text TEXT,
  observed_at TEXT NOT NULL,
  field_support TEXT,            -- JSON array of field names this evidence supports
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_evidence_opp ON source_evidence(opportunity_id);

-- ---------------------------------------------------------------
-- jobs
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS discovery_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_key TEXT NOT NULL UNIQUE,   -- idempotency key (source id + window)
  source_id INTEGER REFERENCES sources(id),
  trigger TEXT NOT NULL,          -- cron | manual | test
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','running','success','failed','skipped')),
  attempt INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  locked_at TEXT,
  lock_expires_at TEXT,
  started_at TEXT,
  finished_at TEXT,
  items_processed INTEGER,
  error_detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON discovery_jobs(status, created_at DESC);

-- ---------------------------------------------------------------
-- Release 1 tables (schema now, features later)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS saved_opportunities (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  saved_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, opportunity_id)
);

CREATE TABLE IF NOT EXISTS user_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  match_score REAL NOT NULL,
  matched_criteria TEXT,         -- JSON array
  unmatched_criteria TEXT,       -- JSON array
  missing_information TEXT,      -- JSON array
  reasons TEXT,                  -- JSON array
  evaluated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, opportunity_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  opportunity_id INTEGER REFERENCES opportunities(id) ON DELETE SET NULL,
  delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (delivery_status IN ('pending','sent','failed','suppressed')),
  idempotency_key TEXT UNIQUE,
  payload TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT,
  error_detail TEXT
);

-- ---------------------------------------------------------------
-- ops
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_kind TEXT NOT NULL,       -- job_failed | adapter_error | security | info
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warn','error')),
  source_id INTEGER REFERENCES sources(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  detail TEXT,                    -- JSON
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_events_kind ON system_events(event_kind, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  metadata TEXT,                  -- JSON, safe metadata only
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
