BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE trash_receipt (
 account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
 entity text NOT NULL,
 record_id text NOT NULL,
 generation uuid NOT NULL,
 actor_id text NOT NULL,
 restored_at timestamp(3) NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,entity,record_id,generation)
);
CREATE INDEX trash_receipt_expiry ON trash_receipt(restored_at);
COMMIT;
