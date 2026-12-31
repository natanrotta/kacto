BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE crm_batch_receipt(
 account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
 batch_id text NOT NULL,
 expected integer NOT NULL CHECK(expected>=0),
 confirmed_at timestamp(3) NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,batch_id)
);
CREATE INDEX crm_receipt_expiry ON crm_batch_receipt(confirmed_at);
-- A receipt is visible exactly when the rows in the protocol commit.
CREATE FUNCTION crm_close_batch() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 INSERT INTO crm_batch_receipt(account_id,batch_id,expected)
 SELECT NEW.account_id,NEW.id,count(*)::int FROM account_event
  WHERE account_id=NEW.account_id AND batch_id=NEW.id;
 RETURN NULL;
END $$;
CREATE TRIGGER bulk_finished AFTER UPDATE OF finished_at ON bulk_operation FOR EACH ROW
 WHEN (OLD.finished_at IS NULL AND NEW.finished_at IS NOT NULL) EXECUTE FUNCTION crm_close_batch();
CREATE TRIGGER import_finished AFTER UPDATE OF status ON contact_import FOR EACH ROW
 WHEN (OLD.status IS DISTINCT FROM NEW.status AND NEW.status='COMPLETED') EXECUTE FUNCTION crm_close_batch();

CREATE FUNCTION crm_batch_ready(tenant text,batch text) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT NOT EXISTS(SELECT FROM account_event WHERE account_id=tenant AND batch_id=batch AND seq IS NULL)
 AND NOT EXISTS(SELECT FROM bulk_operation WHERE account_id=tenant AND id=batch AND finished_at IS NULL)
 AND NOT EXISTS(SELECT FROM contact_import WHERE account_id=tenant AND id=batch AND status='PROCESSING')
 AND NOT EXISTS(SELECT FROM crm_batch_receipt r WHERE r.account_id=tenant AND r.batch_id=batch
   AND r.expected<>(SELECT count(*) FROM account_event e WHERE e.account_id=tenant AND e.batch_id=batch AND e.seq IS NOT NULL))
$$;
COMMIT;
