BEGIN;
SET LOCAL lock_timeout='5s';
-- Save only the display name at removal. A later change to the user's
-- profile in another account must never be visible through this list.
ALTER TABLE account_membership ADD COLUMN deletion_id uuid, ADD COLUMN retired_name text;
CREATE FUNCTION crm_member_retirement() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF NEW.deleted_at IS NULL THEN
    NEW.deletion_id:=NULL;
    NEW.retired_name:=NULL;
  ELSIF OLD.deleted_at IS NULL AND NOT NEW.is_owner THEN
    SELECT name INTO NEW.retired_name FROM public."user" WHERE id=NEW.user_id AND deleted_at IS NULL;
    IF FOUND THEN NEW.deletion_id:=gen_random_uuid(); END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER crm_retire_member BEFORE UPDATE OF deleted_at ON account_membership
  FOR EACH ROW EXECUTE FUNCTION crm_member_retirement();
CREATE TABLE crm_purge_family(
  account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
  entity text NOT NULL,
  PRIMARY KEY(account_id,entity)
);
COMMIT;
