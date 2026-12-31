BEGIN;
SET LOCAL lock_timeout='5s';
-- Alternate identifiers live with the surviving record. They never grant
-- permission to send or to change an opt-out.
CREATE TABLE contact_secondary_identity(
 account_id text NOT NULL,
 contact_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('email','phone')),
 value text NOT NULL,
 PRIMARY KEY(account_id,kind,value),
 FOREIGN KEY(contact_id,account_id) REFERENCES contact(id,account_id) ON DELETE CASCADE
);
CREATE INDEX contact_secondary_owner ON contact_secondary_identity(contact_id);
ALTER TABLE contact_merge ADD COLUMN actor_user_id text, ADD COLUMN revision text;
CREATE UNIQUE INDEX contact_merge_confirmed ON contact_merge(account_id,revision) WHERE revision IS NOT NULL;
CREATE FUNCTION guard_secondary_contact() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.deleted_at IS NULL AND EXISTS(
   SELECT FROM contact_secondary_identity i JOIN contact c ON c.account_id=i.account_id AND c.id=i.contact_id
   WHERE i.account_id=NEW.account_id AND i.contact_id<>NEW.id AND c.deleted_at IS NULL
    AND ((i.kind='email' AND i.value=NEW.email) OR
      (i.kind='phone' AND i.value=(SELECT e164 FROM phone WHERE id=NEW.phone_id AND account_id=NEW.account_id)))) THEN
  RAISE unique_violation USING MESSAGE='Identity belongs to a merged contact',CONSTRAINT='contact_secondary_identity_pkey';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER contact_secondary_guard BEFORE INSERT OR UPDATE OF email,phone_id,deleted_at ON contact
 FOR EACH ROW EXECUTE FUNCTION guard_secondary_contact();
COMMIT;
