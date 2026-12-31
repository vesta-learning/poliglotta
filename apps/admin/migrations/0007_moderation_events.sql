CREATE TABLE IF NOT EXISTS moderation_events (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agent_tokens(id),
  subject_id TEXT REFERENCES utenti(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK(action IN ('role','bonus')),
  details TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS moderation_by_subject ON moderation_events(subject_id,created_at DESC);
