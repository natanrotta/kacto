BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE contact_import IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM contact_import WHERE status='PROCESSING') THEN
    RAISE EXCEPTION 'Drain contact import receipts before the atomic cutover';
  END IF;
END $$;
ALTER TABLE contact_import ADD COLUMN confirmed_by text;
COMMIT;
