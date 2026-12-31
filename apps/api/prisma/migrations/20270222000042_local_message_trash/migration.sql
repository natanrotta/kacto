BEGIN;
SET LOCAL lock_timeout='5s';
-- Only an unsent local text can be recovered. Its original message remains
-- the authority for the account, channel and current chat after a merge.
CREATE TABLE archived_local_message (
  id text PRIMARY KEY REFERENCES message(id) ON DELETE CASCADE,
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  deletion_id uuid NOT NULL DEFAULT gen_random_uuid(),
  deleted_at timestamp(3) NOT NULL,
  content text NOT NULL
);
CREATE INDEX archived_local_message_page ON archived_local_message(account_id,deleted_at DESC,id DESC);
CREATE INDEX archived_local_message_expiry ON archived_local_message(deleted_at,id);
COMMIT;
