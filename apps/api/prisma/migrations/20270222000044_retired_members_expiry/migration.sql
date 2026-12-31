CREATE INDEX CONCURRENTLY account_membership_expiry ON account_membership(deleted_at,id) WHERE deleted_at IS NOT NULL AND deletion_id IS NOT NULL;
