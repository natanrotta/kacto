BEGIN;
SET LOCAL lock_timeout = '5s';

-- Merges also occur from channel ingestion, outside the HTTP transaction.
-- Retain meetings, follow the surviving contact and invalidate prior consent.
CREATE FUNCTION calendar_contact_changes() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE calendar_event
     SET contact_id = COALESCE(NEW.merged_into_id, NEW.id),
         invite_hash = NULL, invite_email_hash = NULL, mail_id = NULL,
         version = version + 1, updated_at = CURRENT_TIMESTAMP
   WHERE account_id = NEW.account_id AND contact_id = NEW.id
     AND (NEW.merged_into_id IS NOT NULL OR invite_hash IS NOT NULL);
  RETURN NULL;
END $$;

CREATE TRIGGER calendar_contact_changes AFTER UPDATE OF deleted_at, email ON contact
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND
  (NEW.deleted_at IS NOT NULL OR OLD.email IS DISTINCT FROM NEW.email))
EXECUTE FUNCTION calendar_contact_changes();
COMMIT;
