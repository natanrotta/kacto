CREATE INDEX CONCURRENTLY deal_trash_expiry ON deal(deleted_at,id) WHERE deleted_at IS NOT NULL AND deletion_id IS NOT NULL;
