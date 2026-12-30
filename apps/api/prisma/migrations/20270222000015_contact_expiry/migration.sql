CREATE INDEX CONCURRENTLY contact_trash_expiry ON contact(deleted_at,id) WHERE deleted_at IS NOT NULL AND deletion_id IS NOT NULL;
