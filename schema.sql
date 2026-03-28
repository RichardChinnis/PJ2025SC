-- schema.sql
-- Project 2025 Scorecard Database Schema

BEGIN;

CREATE TABLE IF NOT EXISTS chapters (
  key VARCHAR(5) PRIMARY KEY,
  number INTEGER NOT NULL,
  sub_id VARCHAR(1),
  title TEXT NOT NULL,
  folder TEXT NOT NULL,
  section_number INTEGER NOT NULL,
  section_title TEXT NOT NULL,
  last_refreshed DATE
);

CREATE TABLE IF NOT EXISTS authors (
  chapter_key VARCHAR(5) PRIMARY KEY REFERENCES chapters(key),
  name TEXT NOT NULL,
  influence_vector TEXT NOT NULL,
  organization TEXT,
  "current_role" TEXT,
  selection_analysis TEXT
);

CREATE TABLE IF NOT EXISTS proposals (
  id VARCHAR(12) PRIMARY KEY,
  chapter_key VARCHAR(5) NOT NULL REFERENCES chapters(key),
  short_name TEXT NOT NULL,
  full_text TEXT NOT NULL,
  page TEXT NOT NULL,
  type TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scores (
  proposal_id VARCHAR(12) PRIMARY KEY REFERENCES proposals(id),
  score INTEGER,
  confidence TEXT,
  evidence_summary TEXT,
  notes TEXT,
  scored_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS evidence (
  id SERIAL PRIMARY KEY,
  proposal_id VARCHAR(12) NOT NULL REFERENCES proposals(id),
  url TEXT NOT NULL,
  tier INTEGER NOT NULL,
  tier_label TEXT NOT NULL,
  date TEXT,
  summary TEXT NOT NULL,
  direction TEXT NOT NULL,
  author_org_flag BOOLEAN DEFAULT FALSE,
  author_org_note TEXT,
  created_date DATE NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (proposal_id, url)
);

CREATE TABLE IF NOT EXISTS verification (
  evidence_id INTEGER PRIMARY KEY REFERENCES evidence(id),
  verdict TEXT NOT NULL,
  notes TEXT,
  checked_date DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS metadata (
  key VARCHAR(32) PRIMARY KEY,
  value INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_proposals_chapter ON proposals(chapter_key);
CREATE INDEX IF NOT EXISTS idx_evidence_proposal ON evidence(proposal_id);
CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score);

INSERT INTO metadata (key, value) VALUES ('version', 1) ON CONFLICT DO NOTHING;

COMMIT;
