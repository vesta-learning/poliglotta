CREATE TABLE IF NOT EXISTS report_authors (
  report_id TEXT PRIMARY KEY REFERENCES segnalazioni(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS report_authors_user ON report_authors(user_id);
CREATE INDEX IF NOT EXISTS segnalazioni_status_created ON segnalazioni(status, created_at DESC);
CREATE INDEX IF NOT EXISTS segnalazioni_domanda ON segnalazioni(domanda_id, created_at DESC);
CREATE INDEX IF NOT EXISTS question_votes_user ON question_votes(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS neutral_votes (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  reason TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(record_id, user_id)
);
CREATE INDEX IF NOT EXISTS neutral_votes_user ON neutral_votes(user_id, created_at DESC);
CREATE VIEW IF NOT EXISTS question_ballots AS
  SELECT q.id, q.record_id, q.user_id, q.vote,
    COALESCE(r.rating, CASE q.vote WHEN 'good' THEN 4 ELSE 2 END) AS rating,
    q.weight, q.reason, q.created_at AS updated_at
  FROM question_votes q LEFT JOIN vote_ratings r USING(record_id,user_id)
  UNION ALL SELECT id, record_id, user_id, 'neutral', 3, 0, reason, created_at FROM neutral_votes;
