BEGIN;
-- A destination can carry credentials anywhere in its URL. Retain only the
-- subscription and give the disabled replacement a different delivery id.
CREATE TABLE archived_account_webhook (
 id text PRIMARY KEY, account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
 event_types text[] NOT NULL, pipeline_ids text[] NOT NULL,
 deleted_at timestamp(3) NOT NULL DEFAULT timezone('UTC',clock_timestamp()),
 deletion_id uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE INDEX archived_hook_page ON archived_account_webhook(account_id,deleted_at,id);
CREATE INDEX archived_hook_expiry ON archived_account_webhook(deleted_at,id);
ALTER TABLE account_webhook ADD CONSTRAINT restored_hook_inactive CHECK
  ((url<>'' AND sealed_secret<>'') OR (url='' AND sealed_secret='' AND paused_at IS NOT NULL)) NOT VALID;
COMMIT;
