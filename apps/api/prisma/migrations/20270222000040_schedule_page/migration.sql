CREATE INDEX CONCURRENTLY schedule_retired_page ON scheduled_message(account_id,deleted_at,id) WHERE deleted_at IS NOT NULL;
