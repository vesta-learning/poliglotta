CREATE INDEX IF NOT EXISTS content_revisions_proposal ON content_revisions(proposal_id) WHERE proposal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS approved_proposals_author ON proposte(user_id, item_slug, id) WHERE status = 'approved';
