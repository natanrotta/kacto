BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE contact_import ADD COLUMN attempts int NOT NULL DEFAULT 0,
 ADD COLUMN retry_at timestamp(3), ADD COLUMN dead_at timestamp(3);
COMMIT;
