BEGIN;
SET LOCAL lock_timeout='5s';
-- A sender which already owns a lease can still settle its result. If it
-- crashes, never resend an ambiguous delivery after restoring the parent.
ALTER TABLE scheduled_message ADD COLUMN interrupted_at timestamp(3);
CREATE FUNCTION crm_suspend_chat_schedules() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  UPDATE public.scheduled_message
    SET status=CASE WHEN claimed_at IS NULL THEN 'PAUSED'::public.scheduled_message_status ELSE status END,
        interrupted_at=CASE WHEN claimed_at IS NOT NULL THEN NEW.deleted_at END,
        updated_at=clock_timestamp()
    WHERE account_id=NEW.account_id AND chat_id=NEW.id AND status='SCHEDULED';
  RETURN NEW;
END $$;
CREATE TRIGGER crm_pause_chat AFTER UPDATE OF deleted_at ON chat FOR EACH ROW
WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL) EXECUTE FUNCTION crm_suspend_chat_schedules();
-- Existing tombstones must obey the same rule on their first restoration.
-- Run in the coordinated migration window with all old writers drained.
UPDATE scheduled_message s
SET status=CASE WHEN s.claimed_at IS NULL THEN 'PAUSED'::scheduled_message_status ELSE s.status END,
    interrupted_at=CASE WHEN s.claimed_at IS NOT NULL THEN c.deleted_at END,
    updated_at=clock_timestamp()
FROM chat c
WHERE s.account_id=c.account_id AND s.chat_id=c.id AND s.device_id=c.device_id
  AND c.deleted_at IS NOT NULL AND s.status='SCHEDULED';
COMMIT;
