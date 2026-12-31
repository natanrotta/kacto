BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TYPE scheduled_message_status ADD VALUE IF NOT EXISTS 'PAUSED';
ALTER TABLE scheduled_message ADD COLUMN deleted_at timestamp(3),
  ADD COLUMN deletion_id uuid,
  ADD CONSTRAINT scheduled_message_retired CHECK (deleted_at IS NULL OR
    (status='CANCELED' AND deletion_id IS NOT NULL)) NOT VALID;
COMMIT;
