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
