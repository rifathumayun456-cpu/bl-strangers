PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS academic_sessions (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  department_id TEXT NOT NULL REFERENCES departments(id),
  session_id TEXT NOT NULL REFERENCES academic_sessions(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  blocked_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_guests_expiry ON guests(expires_at);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL,
  reported_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker_id TEXT NOT NULL,
  blocked_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker_id, blocked_id)
);
-- Replace the sample rows below with the college's verified official list.
INSERT OR IGNORE INTO academic_sessions(id,label) VALUES
 ('2021-22','২০২১-২২'),('2022-23','২০২২-২৩'),('2023-24','২০২৩-২৪'),
 ('2024-25','২০২৪-২৫'),('2025-26','২০২৫-২৬');
-- Department rows are intentionally not invented. Add verified departments, e.g.:
-- INSERT INTO departments(id,name) VALUES ('management','Management');
