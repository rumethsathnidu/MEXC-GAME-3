CREATE TABLE IF NOT EXISTS attempts (
  token TEXT PRIMARY KEY,
  start_ms INTEGER NOT NULL,
  route TEXT NOT NULL,
  campaign TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS expiry ON attempts(start_ms);
CREATE TABLE IF NOT EXISTS completions (
  id TEXT PRIMARY KEY,
  token TEXT UNIQUE NOT NULL,
  campaign TEXT NOT NULL,
  display_name TEXT NOT NULL,
  x_username TEXT NOT NULL COLLATE NOCASE,
  followed INTEGER NOT NULL,
  reposted INTEGER NOT NULL,
  completed_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  photo BLOB NOT NULL
);
CREATE VIEW IF NOT EXISTS participants AS
  SELECT display_name,x_username,followed,reposted,campaign,completed_utc,id AS card_id
  FROM completions;
