CREATE INDEX CONCURRENTLY chat_trash_expiry ON chat(deleted_at,id) WHERE deleted_at IS NOT NULL AND deletion_id IS NOT NULL;
