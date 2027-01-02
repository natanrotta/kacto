BEGIN;
SET LOCAL lock_timeout='5s';
-- Never infer the original owner from an editable phone after a merge.
-- These are historical IDs, like contact_merge.from_contact_id. Do not
-- cascade or overwrite them when contacts are merged or purged.
ALTER TABLE inbound_review ADD COLUMN strong_contact_id text, ADD COLUMN phone_contact_id text;

CREATE FUNCTION crm_capture_conflict() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
DECLARE
  e json := NEW.envelope::json;
  qr boolean := NEW.type='WHATSAPP';
  strong text := CASE WHEN qr THEN split_part(e#>>'{Chat,JID}','@',1) ELSE e#>>'{from,bsuid}' END;
  digits text := nullif(regexp_replace(CASE WHEN qr THEN e#>>'{Chat,Phone}' ELSE e#>>'{from,phone}' END,'[^0-9]','','g'),'');
BEGIN
  -- crm_inbound_route still holds the identity locks on both keys.
  -- The strong key can still belong to a deleted contact. Use the same
  -- lookup as the route, independent of person_live_contacts.
  SELECT i.contact_id,l.weak_contact INTO NEW.strong_contact_id,NEW.phone_contact_id
  FROM messaging_identity i
  CROSS JOIN LATERAL person_live_contacts(NEW.account_id,i.channel,i.identifier_type,
      i.scope,strong,'PHONE',digits,digits) l
  WHERE i.account_id=NEW.account_id AND i.channel=chat_channel(NEW.type)
    AND i.identifier_type=(CASE WHEN qr THEN 'LID' ELSE 'BSUID' END)::messaging_identifier_type
    AND i.scope=device_identity_scope(NEW.device_id) AND i.external_id=strong;
  IF NEW.strong_contact_id IS NULL OR NEW.strong_contact_id=NEW.phone_contact_id THEN
    -- A disputed reactivation without two owners cannot be reviewed as
    -- a merge and must never be treated as a pre-migration delivery.
    NEW.reason := 'unverified_return';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER inbound_review_original_owners BEFORE INSERT ON inbound_review
FOR EACH ROW WHEN (NEW.reason='identity_conflict' AND NEW.type IN ('WHATSAPP','WHATSAPP_OFFICIAL'))
EXECUTE FUNCTION crm_capture_conflict();
COMMIT;
