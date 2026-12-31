CREATE UNIQUE INDEX CONCURRENTLY tag_live_label_key ON tag(account_id,lower(label)) WHERE deleted_at IS NULL;
