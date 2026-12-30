BEGIN;
SET LOCAL lock_timeout='5s';
-- A driver change takes an exclusive row lock, while health samples can
-- update non-key limits concurrently with a turn holding FOR KEY SHARE.
CREATE UNIQUE INDEX bulk_executor_fence ON bulk_executor (id,driver,generation);
ALTER TABLE bulk_operation ADD COLUMN requires_tags boolean NOT NULL DEFAULT false;
COMMIT;
