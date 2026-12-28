-- Derived daily XP snapshots recomputed from completed progress IDs (zero drift on curriculum edits).
CREATE TABLE IF NOT EXISTS user_xp_snapshots (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  study_xp INTEGER NOT NULL DEFAULT 0,
  editorial_xp INTEGER NOT NULL DEFAULT 0,
  completed_json TEXT NOT NULL DEFAULT '{}',
  xp_recomputed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS user_xp_snapshots_recomputed ON user_xp_snapshots(xp_recomputed_at);
