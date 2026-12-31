CREATE INDEX CONCURRENTLY schedule_retired_expiry ON scheduled_message(deleted_at,id) WHERE deleted_at IS NOT NULL;
