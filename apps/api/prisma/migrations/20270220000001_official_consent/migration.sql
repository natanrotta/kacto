BEGIN;
SET LOCAL lock_timeout = '3s';

-- What Meta said it charges by, and until when a chat that came from an ad is
-- free of charge (the free entry point).
ALTER TABLE chat ADD COLUMN free_entry_until timestamp(3) without time zone;
ALTER TABLE message ADD COLUMN pricing_model text;

-- What people asked about marketing messages, each time. It is kept by who they
-- are to the business and not by contact: it outlives the contact.
CREATE TABLE whatsapp_marketing_preference (
  id text NOT NULL DEFAULT (gen_random_uuid())::text,
  account_id text NOT NULL,
  scope text NOT NULL,
  bsuid text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  stopped boolean NOT NULL,
  changed_at timestamp(3) without time zone NOT NULL,
  created_at timestamp(3) without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT whatsapp_marketing_preference_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_marketing_preference_who_chk CHECK (bsuid <> '' OR phone <> ''),
  CONSTRAINT whatsapp_marketing_preference_account_id_fkey FOREIGN KEY (account_id) REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX whatsapp_marketing_preference_once_key ON whatsapp_marketing_preference (account_id, scope, bsuid, phone, changed_at, stopped);
CREATE INDEX whatsapp_marketing_preference_account_id_scope_phone_idx ON whatsapp_marketing_preference (account_id, scope, phone);

-- Since when a person takes no marketing message of a business; null when they
-- take it. The last thing they asked counts. The person is a contact, or who
-- has the phone. A phone may have a new owner, so what was asked with a BSUID
-- is only of who has that BSUID, unless theirs is not known.
CREATE FUNCTION public.marketing_stopped_at(p_account_id text, p_scope text, p_contact_id text, p_phone text)
  RETURNS timestamp without time zone LANGUAGE sql STABLE
SET search_path TO 'public'
AS $$
  WITH person AS (
    SELECT p_contact_id AS contact_id WHERE p_contact_id IS NOT NULL
    UNION
    SELECT contact_id FROM messaging_identity
    WHERE p_contact_id IS NULL AND account_id = p_account_id
      AND channel = 'WHATSAPP_CLOUD' AND identifier_type = 'PHONE'
      AND external_id IN (SELECT unnest(phone_forms(p_phone)))
  ), known AS (
    SELECT i.identifier_type, i.scope, i.external_id
    FROM messaging_identity i JOIN person USING (contact_id)
    WHERE i.account_id = p_account_id AND i.channel = 'WHATSAPP_CLOUD'
  ), bsuids AS (
    SELECT external_id FROM known WHERE identifier_type = 'BSUID' AND scope = p_scope
  ), phones AS (
    SELECT unnest(phone_forms(external_id)) AS phone FROM known WHERE identifier_type = 'PHONE'
    UNION SELECT unnest(phone_forms(p_phone))
    -- The one the team saved.
    UNION SELECT unnest(phone_forms(ltrim(p.e164, '+')))
    FROM contact c JOIN phone p ON p.id = c.phone_id
    WHERE c.id = p_contact_id AND c.account_id = p_account_id
  ), last AS (
    SELECT stopped, changed_at FROM whatsapp_marketing_preference p
    WHERE p.account_id = p_account_id AND p.scope = p_scope AND (
      (p.bsuid <> '' AND p.bsuid IN (SELECT external_id FROM bsuids))
      OR (p.phone <> '' AND p.phone IN (SELECT phone FROM phones)
        AND (p.bsuid = '' OR NOT EXISTS (SELECT 1 FROM bsuids))))
    ORDER BY changed_at DESC, stopped DESC
    LIMIT 1)
  SELECT changed_at FROM last WHERE stopped
$$;

-- As before, and the later end of the free entry point stays.
CREATE OR REPLACE FUNCTION public.merge_person_chats(p_from text, p_into text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  gone chat%ROWTYPE;
BEGIN
  IF EXISTS (
    SELECT 1 FROM chat f, chat i
    WHERE f.id = p_from AND i.id = p_into
      AND (f.device_id <> i.device_id OR f.account_id <> i.account_id))
  THEN
    RAISE EXCEPTION 'merge_person_chats: the chats are of two devices';
  END IF;
  UPDATE message m SET chat_id = p_into, updated_at = now()
  WHERE m.chat_id = p_from AND NOT EXISTS (
    SELECT 1 FROM message o
    WHERE o.chat_id = p_into AND o.wa_message_id = m.wa_message_id);
  UPDATE message r SET reply_to_message_id = kept.id
  FROM message dropped
  JOIN message kept ON kept.chat_id = p_into AND kept.wa_message_id = dropped.wa_message_id
  WHERE dropped.chat_id = p_from AND r.chat_id = p_into AND r.reply_to_message_id = dropped.id;

  UPDATE chat c SET
    last_message_at = GREATEST(c.last_message_at, old.last_message_at),
    last_inbound_at = GREATEST(c.last_inbound_at, old.last_inbound_at),
    window_source = CASE
      WHEN COALESCE(old.close_window_at, '-infinity') > COALESCE(c.close_window_at, '-infinity')
      THEN old.window_source ELSE c.window_source END,
    window_opened_at = GREATEST(c.window_opened_at, old.window_opened_at),
    close_window_at = GREATEST(c.close_window_at, old.close_window_at),
    free_entry_until = GREATEST(c.free_entry_until, old.free_entry_until),
    answered_at = GREATEST(c.answered_at, old.answered_at),
    has_post_messages = c.has_post_messages OR old.has_post_messages,
    waiting_since = (
      SELECT w.occurred_at FROM message w
      WHERE w.chat_id = c.id
        AND w.occurred_at > COALESCE(GREATEST(c.answered_at, old.answered_at), '-infinity')
        AND w.type = 'INBOUND'
        AND w.content_type NOT IN ('reaction', 'system')
        AND COALESCE(w.wa_message_id, '') NOT LIKE 'comment:%'
        AND COALESCE(w.wa_message_id, '') NOT LIKE 'mention:%'
      ORDER BY w.occurred_at, w.id
      LIMIT 1),
    announced_at = GREATEST(c.announced_at, old.announced_at),
    reserved_until = GREATEST(c.reserved_until, old.reserved_until),
    dismissed_at = GREATEST(c.dismissed_at, old.dismissed_at),
    updated_at = now()
  FROM chat old
  WHERE c.id = p_into AND old.id = p_from;

  -- What named the chat that leaves names this one from now on. Not a phone's
  -- jid: a phone is found by whoever has it now.
  UPDATE chat_alias SET chat_id = p_into WHERE chat_id = p_from;
  INSERT INTO chat_alias (device_id, alias, chat_id)
  SELECT c.device_id, a, p_into FROM chat c, unnest(ARRAY[c.id, c.jid]) AS a
  WHERE c.id = p_from AND (a = c.id OR a LIKE '%@lid')
  ON CONFLICT (device_id, alias) DO UPDATE SET chat_id = EXCLUDED.chat_id;
  DELETE FROM chat WHERE id = p_from RETURNING * INTO gone;
  -- Only now is it free: two chats cannot have one JID.
  UPDATE chat SET jid = gone.jid
  WHERE id = p_into AND gone.jid LIKE '%@lid' AND COALESCE(jid NOT LIKE '%@lid', true);
END;
$function$;

-- As before, and what people asked about marketing goes along to the business.
CREATE OR REPLACE FUNCTION public.set_official_business(p_official_account_id text, p_business_id text) RETURNS void
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  acc record;
  old_scope text;
  pair record;
  keep text;
  gone text;
BEGIN
  SELECT id, account_id, waba_id, business_id INTO acc FROM whatsapp_official_account
  WHERE id = p_official_account_id FOR UPDATE;
  IF NOT FOUND OR p_business_id IS NULL OR acc.business_id IS NOT DISTINCT FROM p_business_id THEN
    RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('official-business:' || acc.account_id || ':' || p_business_id, 0));
  -- From another business, the people of its other WABAs stay there.
  old_scope := COALESCE(acc.business_id, acc.waba_id);
  UPDATE whatsapp_official_account SET business_id = p_business_id, updated_at = now()
  WHERE id = acc.id;
  IF acc.business_id IS NOT NULL THEN
    RETURN;
  END IF;

  FOR pair IN
    SELECT o.id AS old_id, n.id AS new_id, o.contact_id AS old_contact, n.contact_id AS new_contact
    FROM messaging_identity o
    JOIN messaging_identity n ON n.account_id = o.account_id AND n.channel = o.channel
      AND n.identifier_type = o.identifier_type AND n.scope = p_business_id
      AND n.external_id = o.external_id
    WHERE o.account_id = acc.account_id AND o.channel = 'WHATSAPP_CLOUD'
      AND o.identifier_type = 'BSUID' AND o.scope = old_scope
    ORDER BY o.external_id
  LOOP
    -- As they are now: a merge before this one may have moved them.
    SELECT o.contact_id, n.contact_id INTO pair.old_contact, pair.new_contact
    FROM messaging_identity o, messaging_identity n
    WHERE o.id = pair.old_id AND n.id = pair.new_id;
    keep := NULL;
    gone := NULL;
    IF pair.old_contact <> pair.new_contact THEN
      SELECT id INTO keep FROM contact
      WHERE id IN (pair.old_contact, pair.new_contact) AND deleted_at IS NULL
      ORDER BY created_at, id LIMIT 1;
      SELECT id INTO gone FROM contact
      WHERE id IN (pair.old_contact, pair.new_contact) AND deleted_at IS NULL AND id <> keep;
      IF gone IS NOT NULL THEN
        PERFORM merge_contacts(gone, keep, NULL);
      END IF;
    END IF;
    -- A deleted contact does not take the person from the live one.
    DELETE FROM messaging_identity
    WHERE id = CASE WHEN gone IS NULL AND keep = pair.old_contact THEN pair.new_id ELSE pair.old_id END;
  END LOOP;

  UPDATE messaging_identity SET scope = p_business_id
  WHERE account_id = acc.account_id AND channel = 'WHATSAPP_CLOUD'
    AND identifier_type = 'BSUID' AND scope = old_scope;

  INSERT INTO whatsapp_marketing_preference (account_id, scope, bsuid, phone, stopped, changed_at)
  SELECT account_id, p_business_id, bsuid, phone, stopped, changed_at
  FROM whatsapp_marketing_preference
  WHERE account_id = acc.account_id AND scope = old_scope
  ON CONFLICT DO NOTHING;
  DELETE FROM whatsapp_marketing_preference
  WHERE account_id = acc.account_id AND scope = old_scope;
END;
$function$;

COMMIT;
