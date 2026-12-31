BEGIN;
SET LOCAL lock_timeout='5s';
CREATE FUNCTION crm_purge_permitted(tenant text) RETURNS boolean LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT EXISTS(SELECT FROM crm_purge_control WHERE id=1 AND enabled)
   OR EXISTS(SELECT FROM crm_purge_pilot WHERE account_id=tenant)
$$;
CREATE FUNCTION crm_restore_parent() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF NEW.contact_id IS NOT NULL THEN
   PERFORM 1 FROM contact WHERE id=NEW.contact_id AND account_id=NEW.account_id AND deleted_at IS NULL FOR SHARE;
   IF NOT FOUND THEN RAISE foreign_key_violation USING MESSAGE='Contact unavailable'; END IF;
 END IF;
 IF TG_TABLE_NAME='deal' THEN
   PERFORM 1 FROM pipeline p JOIN pipeline_stage s ON s.pipeline_id=p.id AND s.account_id=p.account_id
    WHERE p.id=NEW.pipeline_id AND p.account_id=NEW.account_id AND s.id=NEW.stage_id
      AND p.deleted_at IS NULL AND s.deleted_at IS NULL FOR SHARE OF p,s;
   IF NOT FOUND THEN RAISE foreign_key_violation USING MESSAGE='Destination unavailable'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER deal_restore_parent BEFORE UPDATE OF deleted_at ON deal
 FOR EACH ROW WHEN(OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL) EXECUTE FUNCTION crm_restore_parent();
CREATE TRIGGER chat_restore_parent BEFORE UPDATE OF deleted_at ON chat
 FOR EACH ROW WHEN(OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL) EXECUTE FUNCTION crm_restore_parent();

-- Minimal routing for unsubscribe links already sent. No campaign, contact,
-- template, counters or receipt body survive in this table.
CREATE TABLE email_unsubscribe_reference(
 recipient_id text PRIMARY KEY,
 account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
 email text NOT NULL
);
CREATE INDEX unsubscribe_reference_tenant ON email_unsubscribe_reference(account_id);
CREATE OR REPLACE FUNCTION public.merge_contacts(p_from text, p_into text, p_trigger_chat text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  gone contact%ROWTYPE;
  kept contact%ROWTYPE;
  twin record;
  keep text;
  merged_chats text[] := '{}';
  moved_chats text[];
  moved_identities text[];
  email_kept text;
BEGIN
  SELECT * INTO gone FROM contact WHERE id = p_from;
  SELECT * INTO kept FROM contact WHERE id = p_into;
  IF gone.account_id IS DISTINCT FROM kept.account_id THEN
    RAISE EXCEPTION 'merge_contacts: the contacts are of two accounts';
  END IF;
  IF gone.deleted_at IS NOT NULL OR kept.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'merge_contacts: a deleted contact never merges';
  END IF;
  PERFORM 1 FROM chat WHERE contact_id IN (p_from, p_into) ORDER BY id FOR UPDATE;
  FOR twin IN
    SELECT f.id AS a, i.id AS b FROM chat f
    JOIN chat i ON i.device_id = f.device_id AND i.contact_id = p_into
      AND i.deleted_at IS NULL
    WHERE f.contact_id = p_from AND f.deleted_at IS NULL
  LOOP
    keep := kept_chat(twin.a, twin.b, p_trigger_chat);
    merged_chats := merged_chats || CASE WHEN keep = twin.a THEN twin.b ELSE twin.a END;
    PERFORM merge_person_chats(CASE WHEN keep = twin.a THEN twin.b ELSE twin.a END, keep);
  END LOOP;
  WITH moved AS (
    UPDATE chat SET contact_id = p_into WHERE contact_id = p_from RETURNING id)
  SELECT COALESCE(array_agg(id ORDER BY id), '{}') INTO moved_chats FROM moved;

  WITH moved AS (
    UPDATE messaging_identity SET contact_id = p_into, updated_at = now()
    WHERE contact_id = p_from RETURNING id)
  SELECT COALESCE(array_agg(id ORDER BY id), '{}') INTO moved_identities FROM moved;
  -- A retired tag remains linked, but cannot receive new links.
  PERFORM 1 FROM contact_tag WHERE account_id=kept.account_id AND contact_id IN (p_from,p_into)
    ORDER BY contact_id,tag_id FOR UPDATE;
  DELETE FROM contact_tag f USING contact_tag t
    WHERE f.contact_id=p_from AND f.account_id=kept.account_id
    AND t.account_id=f.account_id AND t.contact_id=p_into AND t.tag_id=f.tag_id;
  UPDATE contact_tag SET contact_id=p_into WHERE contact_id=p_from AND account_id=kept.account_id;

  UPDATE contact SET
    merged_into_id = p_into,
    deleted_at = now(),
    phone_id = NULL,
    avatar_key = NULL,
    avatar_checked_at = NULL,
    updated_at = now()
  WHERE id = p_from;
  SELECT e INTO email_kept
  FROM unnest(ARRAY[kept.email, gone.email]) WITH ORDINALITY AS u(e, n)
  WHERE e IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM contact o
    WHERE o.account_id = kept.account_id AND o.email = u.e AND o.deleted_at IS NULL
      AND o.id <> p_into)
  ORDER BY n
  LIMIT 1;
  UPDATE contact c SET
    name = CASE
      WHEN c.name_source = 'CHANNEL' AND (gone.name_source = 'USER' OR c.name = '') THEN gone.name
      ELSE c.name END,
    name_source = CASE WHEN gone.name_source = 'USER' THEN 'USER' ELSE c.name_source END,
    email = email_kept,
    phone_id = COALESCE(c.phone_id, gone.phone_id),
    avatar_checked_at = CASE WHEN c.avatar_key IS NULL THEN gone.avatar_checked_at ELSE c.avatar_checked_at END,
    avatar_key = COALESCE(c.avatar_key, gone.avatar_key),
    updated_at = now()
  WHERE c.id = p_into;
  DELETE FROM phone p
  WHERE p.id = gone.phone_id AND NOT EXISTS (SELECT 1 FROM contact WHERE phone_id = p.id);

  INSERT INTO contact_merge (account_id, from_contact_id, into_contact_id, identity_ids,
    chat_ids, merged_chat_ids, trigger_chat_id, channel, email_dropped)
  SELECT kept.account_id, p_from, p_into, moved_identities, moved_chats, merged_chats,
    p_trigger_chat, chat_channel(c.type),
    (kept.email IS NOT NULL AND kept.email IS DISTINCT FROM email_kept)
      OR (gone.email IS NOT NULL AND gone.email IS DISTINCT FROM email_kept)
  FROM (SELECT 1) AS one LEFT JOIN chat c ON c.id = p_trigger_chat;
  INSERT INTO account_event (id, account_id, type, contact_id, chat_id, source, payload, occurred_at)
  VALUES (gen_random_uuid()::text, kept.account_id, 'contact.merged', p_into, p_trigger_chat,
    'system', jsonb_build_object('fromContactId', p_from), clock_timestamp());
END;
$$;
COMMIT;
