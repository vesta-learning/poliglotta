-- Poliglotta Admin — Schema Cloudflare D1

CREATE TABLE IF NOT EXISTS utenti (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  ruolo TEXT NOT NULL CHECK (ruolo IN ('student', 'contributor', 'moderator', 'teacher', 'editor', 'admin')),
  trusted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student', 'contributor', 'moderator', 'teacher', 'editor', 'admin')),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS sessioni (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inviti (
  code TEXT PRIMARY KEY,
  created_by TEXT NOT NULL REFERENCES utenti(id),
  ruolo TEXT NOT NULL CHECK (ruolo IN ('admin', 'editor')),
  used INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS proposte (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES utenti(id),
  item_slug TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('item', 'question')),
  payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS segnalazioni (
  id TEXT PRIMARY KEY,
  domanda_id TEXT NOT NULL,
  messaggio TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at TEXT NOT NULL
);

-- Append one decision per change. A later reinstatement never revives old
-- sessions, unused invitations or proposals held during suspension.
CREATE TABLE IF NOT EXISTS editor_events (
  sequence INTEGER PRIMARY KEY,
  actor TEXT NOT NULL REFERENCES utenti(id),
  editor TEXT NOT NULL REFERENCES utenti(id),
  action TEXT NOT NULL CHECK(action IN ('suspend','reinstate')),
  reason TEXT NOT NULL CHECK(length(trim(reason)) BETWEEN 1 AND 500),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS editor_history ON editor_events(editor, sequence DESC);
CREATE TABLE IF NOT EXISTS held_proposals (
  proposal TEXT PRIMARY KEY REFERENCES proposte(id),
  event INTEGER NOT NULL REFERENCES editor_events(sequence)
);
CREATE VIEW IF NOT EXISTS suspended_editors AS
  SELECT editor FROM editor_events e
  WHERE action='suspend' AND sequence=(SELECT max(sequence) FROM editor_events WHERE editor=e.editor);

CREATE TRIGGER IF NOT EXISTS on_editor_suspension
AFTER INSERT ON editor_events WHEN NEW.action='suspend'
BEGIN
  DELETE FROM sessioni WHERE user_id=NEW.editor;
  UPDATE inviti SET used=1 WHERE created_by=NEW.editor AND used=0;
  INSERT OR IGNORE INTO held_proposals(proposal,event)
    SELECT id, NEW.sequence FROM proposte WHERE user_id=NEW.editor AND status='pending';
END;

-- Scoped, advisory-only LLM reviewer tokens and non-binding review notes.
CREATE TABLE IF NOT EXISTS agent_tokens (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  scopes TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES utenti(id),
  created_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS agent_reviews (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agent_tokens(id),
  record_id TEXT NOT NULL,
  opinion TEXT NOT NULL CHECK (opinion IN ('support', 'oppose', 'uncertain')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 2000),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_reviews_record ON agent_reviews(record_id, created_at DESC);

CREATE TABLE IF NOT EXISTS content_revisions (
  id TEXT PRIMARY KEY,
  item_slug TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('item', 'question')),
  author_id TEXT NOT NULL REFERENCES utenti(id),
  approved_by TEXT NOT NULL REFERENCES utenti(id),
  proposal_id TEXT REFERENCES proposte(id),
  prev_payload TEXT,
  next_payload TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reverted_at TEXT,
  reverted_by TEXT REFERENCES utenti(id),
  revert_reason TEXT
);
CREATE INDEX IF NOT EXISTS content_revisions_author ON content_revisions(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS content_revisions_item ON content_revisions(item_slug, tipo, created_at DESC);

CREATE TABLE IF NOT EXISTS user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  public_profile INTEGER NOT NULL DEFAULT 0,
  website_url TEXT,
  github_url TEXT,
  linkedin_url TEXT,
  bio TEXT,
  recovery_hash TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_reputation (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  credibility REAL NOT NULL DEFAULT 1.0,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 1,
  votes_aligned INTEGER NOT NULL DEFAULT 0,
  votes_misaligned INTEGER NOT NULL DEFAULT 0,
  teacher_agreements INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS question_votes (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('good', 'bad')),
  weight REAL NOT NULL DEFAULT 1.0,
  reason TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(record_id, user_id)
);
CREATE INDEX IF NOT EXISTS question_votes_record ON question_votes(record_id);

CREATE TABLE IF NOT EXISTS teacher_verdicts (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES utenti(id),
  verdict TEXT NOT NULL CHECK (verdict IN ('correct', 'wrong', 'edited')),
  edited_payload TEXT,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS teacher_verdicts_record ON teacher_verdicts(record_id, created_at DESC);

CREATE TABLE IF NOT EXISTS profile_languages (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  studying TEXT NOT NULL,
  known TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vote_ratings (
  record_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating IN (1,2,4,5)),
  PRIMARY KEY (record_id,user_id),
  FOREIGN KEY (record_id,user_id) REFERENCES question_votes(record_id,user_id) ON DELETE CASCADE
);

-- Human-authored changes are staged independently of the public course.
CREATE TABLE IF NOT EXISTS editorial_changes (
  id TEXT PRIMARY KEY,
  author TEXT NOT NULL REFERENCES utenti(id),
  record_id TEXT NOT NULL,
  revision TEXT NOT NULL,
  source_locale TEXT NOT NULL,
  content TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  reviewed_by TEXT REFERENCES utenti(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS approved_source ON editorial_changes(record_id,source_locale)
  WHERE status='approved';
CREATE TABLE IF NOT EXISTS translation_drafts (
  id TEXT PRIMARY KEY,
  change_id TEXT NOT NULL REFERENCES editorial_changes(id),
  locale TEXT NOT NULL,
  agent_id TEXT NOT NULL REFERENCES agent_tokens(id),
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  reviewed_by TEXT REFERENCES utenti(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS current_translation ON translation_drafts(change_id,locale)
  WHERE status!='rejected';

-- Fixed-window request throttling for auth and report endpoints.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

-- Companion Elo table (keeps user_reputation 8-column layout backwards-compatible).
CREATE TABLE IF NOT EXISTS user_elo (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  rating REAL NOT NULL DEFAULT 1000.0,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  chain_bonus REAL NOT NULL DEFAULT 0.0,
  updated_at TEXT NOT NULL
);

-- Append-only, idempotent audit ledger of XP, credibility, and Elo adjustments.
CREATE TABLE IF NOT EXISTS reputation_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  source_id TEXT NOT NULL,
  record_id TEXT,
  xp_delta INTEGER NOT NULL DEFAULT 0,
  credibility_delta REAL NOT NULL DEFAULT 0.0,
  elo_delta INTEGER NOT NULL DEFAULT 0,
  depth INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, kind, source_id)
);
CREATE INDEX IF NOT EXISTS reputation_events_user ON reputation_events(user_id, created_at DESC);

-- Personal contributor tokens (pg_pat_*) available to any registered user (student+) for LLM/Codex workflows.
CREATE TABLE IF NOT EXISTS contributor_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  scopes TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS contributor_tokens_user ON contributor_tokens(user_id, created_at DESC);

-- Crowd & AI-assisted CC BY 4.0 contributions attributed directly to the submitting user account.
CREATE TABLE IF NOT EXISTS community_contributions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES utenti(id),
  token_id TEXT REFERENCES contributor_tokens(id),
  kind TEXT NOT NULL CHECK (kind IN ('translation', 'lesson', 'question', 'vocab')),
  course TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  target_id TEXT NOT NULL,
  source_locale TEXT NOT NULL,
  target_locale TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  license TEXT NOT NULL,
  provenance_json TEXT NOT NULL,
  cc_status TEXT NOT NULL DEFAULT 'verified',
  ai_assisted INTEGER NOT NULL DEFAULT 0,
  tool_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'crowd_ready', 'approved', 'rejected')),
  crowd_score REAL NOT NULL DEFAULT 0.0,
  votes_up INTEGER NOT NULL DEFAULT 0,
  votes_down INTEGER NOT NULL DEFAULT 0,
  reviewed_by TEXT REFERENCES utenti(id),
  review_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS community_contributions_status ON community_contributions(status, crowd_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS community_contributions_user ON community_contributions(user_id, created_at DESC);

-- Weighted peer votes on community contributions (wisdom of the crowds).
CREATE TABLE IF NOT EXISTS contribution_votes (
  id TEXT PRIMARY KEY,
  contribution_id TEXT NOT NULL REFERENCES community_contributions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  vote TEXT NOT NULL CHECK (vote IN ('approve', 'reject')),
  weight REAL NOT NULL DEFAULT 1.0,
  reason TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(contribution_id, user_id)
);
CREATE INDEX IF NOT EXISTS contribution_votes_contrib ON contribution_votes(contribution_id);

-- Bound public signups in the same statement as creation, even under concurrency.
-- Safe with the 64 KiB compressed progress cap: 2,000 * 64 KiB ~= 131 MB worst-case (< 30% of D1 Free 500 MB).
DROP TRIGGER IF EXISTS public_registration_capacity;
CREATE TRIGGER public_registration_capacity
BEFORE INSERT ON utenti
WHEN NEW.ruolo = 'student' AND (SELECT count(*) FROM utenti) >= 2000
BEGIN
  SELECT RAISE(ABORT, 'registration_capacity');
END;

-- Match the account lookup expressions used by registration, login and recovery.
CREATE INDEX IF NOT EXISTS utenti_email_lookup ON utenti(LOWER(email));
CREATE INDEX IF NOT EXISTS profiles_username_lookup ON user_profiles(LOWER(username));
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessioni(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessioni(expires_at);

-- Bound cleanup work per successful login. Active sessions are never evicted.
CREATE TRIGGER IF NOT EXISTS prune_expired_sessions
AFTER INSERT ON sessioni
BEGIN
  DELETE FROM sessioni WHERE token IN (
    SELECT token FROM sessioni WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ','now')
    ORDER BY expires_at LIMIT 16
  );
END;

-- Optional RFC 6238 TOTP 2FA secrets for any registered user (recommended for staff/admin).
CREATE TABLE IF NOT EXISTS user_totp (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  secret TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  last_step INTEGER,
  created_at TEXT NOT NULL,
  verified_at TEXT
);

-- Short-lived one-time nonces binding a Poliglotta session to a Cloudflare Zero Trust Access elevation.
CREATE TABLE IF NOT EXISTS admin_elevations (
  nonce TEXT PRIMARY KEY,
  session_token TEXT NOT NULL REFERENCES sessioni(token) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_elevations_expires ON admin_elevations(expires_at);

-- Sessions verified via Cloudflare Zero Trust Access JWT for privileged admin-only operations.
CREATE TABLE IF NOT EXISTS admin_elevated_sessions (
  session_token TEXT PRIMARY KEY REFERENCES sessioni(token) ON DELETE CASCADE,
  verified_email TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- Compact 16x16 pixel-art avatars (max 16 RGB colors, <= 357 bytes each).
CREATE TABLE IF NOT EXISTS user_avatars (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  pixel_art TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Derived daily XP snapshots recomputed from completed progress IDs (zero drift on curriculum edits).
CREATE TABLE IF NOT EXISTS user_xp_snapshots (
  user_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  study_xp INTEGER NOT NULL DEFAULT 0,
  editorial_xp INTEGER NOT NULL DEFAULT 0,
  completed_json TEXT NOT NULL DEFAULT '{}',
  xp_recomputed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS user_xp_snapshots_recomputed ON user_xp_snapshots(xp_recomputed_at);

CREATE INDEX IF NOT EXISTS content_revisions_proposal ON content_revisions(proposal_id) WHERE proposal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS approved_proposals_author ON proposte(user_id, item_slug, id) WHERE status = 'approved';

-- Cached aggregate user counts per learning league (recomputed at most once every 24h).
CREATE TABLE IF NOT EXISTS league_stats_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  counts_json TEXT NOT NULL,
  total_users INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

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
CREATE INDEX IF NOT EXISTS rate_limits_expiry ON rate_limits(reset_at);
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

-- Additive hot-query indexes and bounded cleanup trigger for expired admin elevation records.
CREATE INDEX IF NOT EXISTS proposte_status_created ON proposte(status, created_at DESC);
CREATE INDEX IF NOT EXISTS proposte_user_status ON proposte(user_id, status);
CREATE INDEX IF NOT EXISTS inviti_creator_used ON inviti(created_by, used);
CREATE INDEX IF NOT EXISTS editorial_changes_status_created ON editorial_changes(status, created_at DESC);
CREATE INDEX IF NOT EXISTS editorial_changes_record_status ON editorial_changes(record_id, status);
CREATE INDEX IF NOT EXISTS translation_drafts_status_created ON translation_drafts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS translation_drafts_change ON translation_drafts(change_id, status);
CREATE INDEX IF NOT EXISTS teacher_verdicts_teacher ON teacher_verdicts(teacher_id, created_at DESC);
CREATE INDEX IF NOT EXISTS admin_elevated_sessions_expiry ON admin_elevated_sessions(expires_at);

CREATE TRIGGER IF NOT EXISTS prune_expired_elevations
AFTER INSERT ON admin_elevations
BEGIN
  DELETE FROM admin_elevations WHERE nonce IN (
    SELECT nonce FROM admin_elevations WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ','now')
    ORDER BY expires_at LIMIT 16
  );
  DELETE FROM admin_elevated_sessions WHERE session_token IN (
    SELECT session_token FROM admin_elevated_sessions WHERE expires_at < strftime('%Y-%m-%dT%H:%M:%fZ','now')
    ORDER BY expires_at LIMIT 16
  );
END;
