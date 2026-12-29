-- Cached aggregate user counts per learning league (recomputed at most once every 24h).
CREATE TABLE IF NOT EXISTS league_stats_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  counts_json TEXT NOT NULL,
  total_users INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
