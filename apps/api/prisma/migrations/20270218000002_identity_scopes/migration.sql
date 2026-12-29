-- The scope of an identity is Meta's, not the device's row: a BSUID is of a
-- business (of its WABA, while Meta did not tell the business), an IGSID of an
-- Instagram professional account. An account connected again knows the people
-- of before.
ALTER TABLE whatsapp_official_account ADD COLUMN business_id text;

-- Null for a device that has no account of Meta's.
CREATE FUNCTION public.device_identity_scope(p_device_id text) RETURNS text
LANGUAGE sql STABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE d.type
    WHEN 'WHATSAPP_OFFICIAL' THEN COALESCE(a.business_id, a.waba_id)
    WHEN 'INSTAGRAM' THEN i.instagram_id
    ELSE '' END
  FROM device d
  LEFT JOIN device_whatsapp_official o ON o.device_id = d.id
  LEFT JOIN whatsapp_official_account a ON a.id = o.official_account_id
  LEFT JOIN device_instagram i ON i.device_id = d.id
  WHERE d.id = p_device_id;
$function$;

UPDATE messaging_identity m SET scope = a.waba_id
FROM whatsapp_official_account a
WHERE m.identifier_type = 'BSUID' AND m.account_id = a.account_id AND m.scope = a.id;

UPDATE messaging_identity m SET scope = i.instagram_id
FROM device_instagram i
WHERE m.identifier_type = 'IGSID' AND m.account_id = i.account_id AND m.scope = i.device_id;

CREATE OR REPLACE FUNCTION public.inbound_dropped(p_device_id text, p_jid text, p_lid text, p_phone text, p_bsuid text, p_igsid text, p_username text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  dev record;
  ch messaging_channel;
  digits text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  found_chat record;
  strong_type messaging_identifier_type;
  strong_scope text := '';
  strong_value text;
  weak_type messaging_identifier_type;
  weak_value text;
  live_contact text;
  has_chat boolean := false;
BEGIN
  SELECT d.id, d.account_id, d.type, device_identity_scope(d.id) AS scope INTO dev
  FROM device d WHERE d.id = p_device_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  ch := chat_channel(dev.type);

  IF dev.type = 'WHATSAPP' THEN
    SELECT c.id, c.deleted_at IS NOT NULL AS chat_deleted,
        ct.deleted_at IS NOT NULL AND ct.merged_into_id IS NULL AS contact_deleted
      INTO found_chat
    FROM chat c LEFT JOIN contact ct ON ct.id = c.contact_id
    WHERE c.device_id = p_device_id AND c.jid = ANY(p_jid || ARRAY(
      SELECT f || '@s.whatsapp.net' FROM unnest(phone_forms(digits)) AS f))
    ORDER BY c.jid IS NOT DISTINCT FROM p_jid DESC, c.deleted_at IS NULL DESC, c.id
    LIMIT 1;
    has_chat := FOUND;
    IF has_chat AND NOT found_chat.contact_deleted THEN
      RETURN found_chat.chat_deleted;
    END IF;
    -- A group is nobody's contact.
    IF p_jid LIKE '%@g.us' THEN
      RETURN false;
    END IF;
  END IF;

  CASE dev.type
    WHEN 'WHATSAPP' THEN
      strong_type := 'LID'; weak_type := 'PHONE';
      strong_value := NULLIF(btrim(p_lid), ''); weak_value := digits;
    WHEN 'WHATSAPP_OFFICIAL' THEN
      strong_type := 'BSUID'; weak_type := 'PHONE';
      strong_value := NULLIF(btrim(p_bsuid), ''); weak_value := digits;
      strong_scope := dev.scope;
    ELSE
      strong_type := 'IGSID'; weak_type := 'IG_USERNAME';
      strong_value := NULLIF(btrim(p_igsid), '');
      weak_value := NULLIF(lower(btrim(p_username)), '');
      strong_scope := dev.scope;
  END CASE;
  SELECT COALESCE(l.strong_contact, l.weak_contact) INTO live_contact
  FROM person_live_contacts(dev.account_id, ch, strong_type, strong_scope, strong_value,
    weak_type, weak_value, digits) AS l;

  IF live_contact IS NULL THEN
    RETURN has_chat OR EXISTS (
      SELECT 1 FROM person_deleted_contacts(dev.account_id, ch, strong_type, strong_scope,
        strong_value, weak_type, weak_value, digits));
  END IF;
  IF EXISTS (SELECT 1 FROM chat c WHERE c.contact_id = live_contact
      AND c.device_id = p_device_id AND c.deleted_at IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM chat c WHERE c.contact_id = live_contact
      AND c.device_id = p_device_id AND c.deleted_at IS NULL)
  THEN
    RETURN true;
  END IF;
  PERFORM release_deleted_chats(p_device_id, p_jid, digits, p_bsuid, p_igsid, p_username);
  RETURN false;
END;
$function$;

CREATE OR REPLACE FUNCTION public.person_chat(p_device_id text, p_phone text, p_bsuid text, p_igsid text, p_username text, p_display_name text, p_previous_bsuid text DEFAULT NULL::text, p_known_chat text DEFAULT NULL::text, p_inbound boolean DEFAULT false)
 RETURNS TABLE(linked_contact_id text, linked_chat_id text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  dev record;
  ch messaging_channel;
  strong_type messaging_identifier_type;
  strong_scope text := '';
  strong_value text;
  weak_type messaging_identifier_type;
  weak_value text;
  digits text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  live record;
  previous_contact text;
  person_chat_id text;
BEGIN
  -- The scope stays as it is until the end (`set_official_business`).
  PERFORM 1 FROM whatsapp_official_account a
  JOIN device_whatsapp_official o ON o.official_account_id = a.id
  WHERE o.device_id = p_device_id
  FOR SHARE OF a;
  SELECT d.id, d.account_id, d.type, device_identity_scope(d.id) AS scope INTO dev
  FROM device d WHERE d.id = p_device_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  CASE dev.type
    WHEN 'WHATSAPP_OFFICIAL' THEN
      IF dev.scope IS NULL THEN
        RETURN;
      END IF;
      -- Nor does another WABA join the business meanwhile.
      PERFORM pg_advisory_xact_lock_shared(
        hashtextextended('official-business:' || dev.account_id || ':' || dev.scope, 0));
      ch := 'WHATSAPP_CLOUD'; strong_type := 'BSUID'; weak_type := 'PHONE';
      strong_value := NULLIF(btrim(p_bsuid), ''); weak_value := digits;
      strong_scope := dev.scope;
    WHEN 'INSTAGRAM' THEN
      ch := 'INSTAGRAM'; strong_type := 'IGSID'; weak_type := 'IG_USERNAME';
      strong_value := NULLIF(btrim(p_igsid), '');
      weak_value := NULLIF(lower(btrim(p_username)), '');
      strong_scope := dev.scope;
    ELSE
      RETURN;
  END CASE;
  IF strong_value IS NULL AND weak_value IS NULL THEN
    RETURN;
  END IF;

  -- The keys of `resolve_chat_contact` (it takes them again), before any row.
  PERFORM lock_person_keys(dev.account_id, ch, strong_type, strong_scope, strong_value,
    p_previous_bsuid, weak_type, weak_value, digits);

  IF p_inbound AND inbound_dropped(p_device_id, NULL, NULL, p_phone, p_bsuid, p_igsid, p_username) THEN
    RAISE EXCEPTION 'message for a deleted chat' USING ERRCODE = 'PD001';
  END IF;

  FOR attempt IN 1..3 LOOP
    SELECT l.strong_contact, l.weak_contact INTO live
    FROM person_live_contacts(dev.account_id, ch, strong_type, strong_scope, strong_value,
      weak_type, weak_value, digits) AS l;
    previous_contact := NULL;
    IF p_previous_bsuid IS NOT NULL AND strong_type = 'BSUID' THEN
      SELECT i.contact_id INTO previous_contact FROM messaging_identity i
      JOIN contact c ON c.id = i.contact_id AND c.deleted_at IS NULL
      WHERE i.account_id = dev.account_id AND i.channel = ch AND i.identifier_type = 'BSUID'
        AND i.scope = strong_scope AND i.external_id = p_previous_bsuid;
    END IF;
    person_chat_id := NULL;
    SELECT c.id INTO person_chat_id FROM chat c
    WHERE c.device_id = p_device_id AND c.deleted_at IS NULL
      AND (c.contact_id IN (live.strong_contact, previous_contact, live.weak_contact)
        OR c.id = p_known_chat)
    ORDER BY CASE
        WHEN c.contact_id = live.strong_contact THEN 0
        WHEN c.contact_id = previous_contact THEN 1
        WHEN c.id = p_known_chat THEN 2
        ELSE 3 END,
      c.id
    LIMIT 1;
    IF person_chat_id IS NULL THEN
      INSERT INTO chat (account_id, device_id, type)
      VALUES (dev.account_id, p_device_id, dev.type)
      RETURNING id INTO person_chat_id;
    END IF;
    RETURN QUERY
      SELECT r.linked_contact_id, r.linked_chat_id
      FROM resolve_chat_contact(person_chat_id, NULL, p_phone, p_bsuid, p_igsid, p_username,
        p_display_name, p_previous_bsuid) AS r;
    IF FOUND THEN
      RETURN;
    END IF;
    -- Merged away or deleted while this waited for it.
    IF p_inbound AND EXISTS (SELECT 1 FROM chat WHERE id = person_chat_id AND deleted_at IS NOT NULL) THEN
      RAISE EXCEPTION 'message for a deleted chat' USING ERRCODE = 'PD001';
    END IF;
  END LOOP;
  -- Bad timing: the writer tries the transaction again (40001).
  RAISE EXCEPTION 'person_chat: the chat kept moving' USING ERRCODE = '40001';
END;
$function$;

CREATE OR REPLACE FUNCTION public.resolve_chat_contact(p_chat_id text, p_lid text, p_phone text, p_bsuid text, p_igsid text, p_username text, p_display_name text, p_previous_bsuid text DEFAULT NULL::text)
 RETURNS TABLE(linked_contact_id text, linked_chat_id text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  chat_row record;
  ch messaging_channel;
  strong_type messaging_identifier_type;
  strong_scope text := '';
  strong_value text;
  weak_type messaging_identifier_type;
  weak_value text;
  digits text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  -- The contact's phone: the form that is dialed.
  dialable text := phone_dialable(digits);
  calling_code text;
  wa_username text;
  display text := NULLIF(btrim(left(btrim(regexp_replace(
    COALESCE(p_display_name, ''), '[[:cntrl:]]', '', 'g')), 120)), '');
  stand_in text;
  strong_contact text;
  weak_contact text;
  previous_contact text;
  twin_contact text;
  candidates text[];
  survivor text;
  other text;
  phone_row record;
  handed record;
  moved text[];
  is_new boolean := false;
  changed text[] := '{}';
BEGIN
  -- Read unlocked: the identity keys come before any row lock.
  SELECT id, account_id, device_id, type, is_group, deleted_at INTO chat_row
  FROM chat WHERE id = p_chat_id;
  IF NOT FOUND OR chat_row.is_group OR chat_row.deleted_at IS NOT NULL THEN
    RETURN;
  END IF;

  CASE chat_row.type
    WHEN 'WHATSAPP' THEN
      ch := 'WHATSAPP_WEB'; strong_type := 'LID'; weak_type := 'PHONE';
      strong_value := NULLIF(btrim(p_lid), ''); weak_value := digits;
    WHEN 'WHATSAPP_OFFICIAL' THEN
      ch := 'WHATSAPP_CLOUD'; strong_type := 'BSUID'; weak_type := 'PHONE';
      strong_value := NULLIF(btrim(p_bsuid), ''); weak_value := digits;
      strong_scope := device_identity_scope(chat_row.device_id);
      wa_username := NULLIF(lower(ltrim(btrim(p_username), '@')), '');
      IF strong_scope IS NULL THEN
        RETURN QUERY SELECT NULL::text, p_chat_id;
        RETURN;
      END IF;
    WHEN 'INSTAGRAM' THEN
      ch := 'INSTAGRAM'; strong_type := 'IGSID'; weak_type := 'IG_USERNAME';
      strong_value := NULLIF(btrim(p_igsid), '');
      weak_value := NULLIF(lower(btrim(p_username)), '');
      strong_scope := device_identity_scope(chat_row.device_id);
    ELSE
      RETURN QUERY SELECT NULL::text, p_chat_id;
      RETURN;
  END CASE;
  IF strong_value IS NULL AND weak_value IS NULL THEN
    RETURN QUERY SELECT NULL::text, p_chat_id;
    RETURN;
  END IF;
  IF weak_type = 'PHONE' THEN
    calling_code := contact_phone_code(dialable);
  END IF;

  PERFORM lock_person_keys(chat_row.account_id, ch, strong_type, strong_scope, strong_value,
    p_previous_bsuid, weak_type, weak_value, digits);

  -- Now the chat, as it is under the keys: merged away or deleted meanwhile,
  -- nothing for it.
  SELECT id, account_id, device_id, type, is_group, deleted_at INTO chat_row
  FROM chat WHERE id = p_chat_id FOR UPDATE;
  IF NOT FOUND OR chat_row.is_group OR chat_row.deleted_at IS NOT NULL THEN
    RETURN;
  END IF;

  IF p_previous_bsuid IS NOT NULL AND strong_type = 'BSUID' AND strong_value IS NOT NULL THEN
    UPDATE messaging_identity SET external_id = strong_value, updated_at = now()
    WHERE account_id = chat_row.account_id AND channel = ch AND identifier_type = 'BSUID'
      AND scope = strong_scope AND external_id = p_previous_bsuid
      AND NOT EXISTS (
        SELECT 1 FROM messaging_identity
        WHERE account_id = chat_row.account_id AND channel = ch AND identifier_type = 'BSUID'
          AND scope = strong_scope AND external_id = strong_value);
    SELECT i.contact_id INTO previous_contact FROM messaging_identity i
    JOIN contact c ON c.id = i.contact_id AND c.deleted_at IS NULL
    WHERE i.account_id = chat_row.account_id AND i.channel = ch AND i.identifier_type = 'BSUID'
      AND i.scope = strong_scope AND i.external_id = p_previous_bsuid;
  END IF;

  SELECT l.strong_contact, l.weak_contact INTO strong_contact, weak_contact
  FROM person_live_contacts(chat_row.account_id, ch, strong_type, strong_scope, strong_value,
    weak_type, weak_value, digits) AS l;

  -- The person as two contacts, one phone in two forms, from before phones
  -- were compared by one key. Never one the channel knows by another key.
  IF calling_code IS NOT NULL THEN
    SELECT c.id INTO twin_contact
    FROM phone p JOIN contact c ON c.phone_id = p.id AND c.deleted_at IS NULL
    WHERE p.account_id = chat_row.account_id AND p.owner_type = 'CONTACT'
      AND p.e164 = '+' || dialable
      AND EXISTS (
        SELECT 1 FROM contact o JOIN phone op ON op.id = o.phone_id
        WHERE o.id IN (strong_contact, weak_contact) AND o.id <> c.id
          AND op.e164 IN (SELECT '+' || f FROM unnest(phone_forms(digits)) AS f))
      AND NOT EXISTS (
        SELECT 1 FROM messaging_identity i
        WHERE i.contact_id = c.id AND i.channel = ch AND i.identifier_type = strong_type
          AND i.scope = strong_scope);
  END IF;

  candidates := ARRAY(
    SELECT id FROM contact
    WHERE id IN (strong_contact, weak_contact, previous_contact, twin_contact) AND deleted_at IS NULL
    ORDER BY id FOR UPDATE);
  SELECT id INTO survivor FROM contact WHERE id = ANY(candidates) ORDER BY created_at, id LIMIT 1;

  stand_in := CASE
    WHEN weak_type = 'PHONE' AND digits IS NOT NULL THEN '+' || dialable
    WHEN COALESCE(weak_value, wa_username) IS NOT NULL THEN '@' || COALESCE(weak_value, wa_username)
    END;
  IF survivor IS NULL THEN
    INSERT INTO contact (account_id, name, name_source, source)
    VALUES (chat_row.account_id, COALESCE(display, stand_in, ''), 'CHANNEL', 'CHANNEL')
    RETURNING id INTO survivor;
    is_new := true;
    INSERT INTO account_event (id, account_id, type, contact_id, chat_id, source, payload, occurred_at)
    VALUES (gen_random_uuid()::text, chat_row.account_id, 'contact.created', survivor, p_chat_id,
      'system', jsonb_build_object('source', 'CHANNEL'), clock_timestamp());
  ELSE
    FOREACH other IN ARRAY candidates LOOP
      IF other <> survivor THEN
        PERFORM merge_contacts(other, survivor, p_chat_id);
      END IF;
    END LOOP;
    UPDATE contact c SET
      name = COALESCE(display, NULLIF(c.name, ''), stand_in, ''),
      updated_at = now()
    WHERE c.id = survivor AND c.name_source = 'CHANNEL'
      AND c.name IS DISTINCT FROM COALESCE(display, NULLIF(c.name, ''), stand_in, '');
    IF FOUND THEN
      changed := changed || 'name'::text;
    END IF;
  END IF;

  -- A deleted contact that still holds the person gives its identities of
  -- the channel to this one: the only way a deleted person's identifiers come
  -- back into use. All of them, so the person's other key (the LID of a phone
  -- start) reaches this contact too.
  FOR handed IN
    SELECT d.contact_id FROM person_deleted_contacts(chat_row.account_id, ch, strong_type,
      strong_scope, strong_value, weak_type, weak_value, digits) AS d
    ORDER BY d.contact_id
  LOOP
    WITH m AS (
      UPDATE messaging_identity SET contact_id = survivor, updated_at = now()
      WHERE contact_id = handed.contact_id AND channel = ch
      RETURNING id)
    SELECT COALESCE(array_agg(id ORDER BY id), '{}') INTO moved FROM m;
    INSERT INTO contact_merge (account_id, kind, from_contact_id, into_contact_id,
      identity_ids, chat_ids, merged_chat_ids, trigger_chat_id, channel)
    VALUES (chat_row.account_id, 'HANDOVER', handed.contact_id, survivor, moved,
      '{}', '{}', p_chat_id, ch);
  END LOOP;

  -- What the channel says now is the newest of its type on the contact
  -- (`updated_at`, read as the send address: `chat-person.ts`): written with
  -- the clock, after what a merge moved in this transaction, and touched only
  -- when another identity of its type is newer.
  INSERT INTO messaging_identity (account_id, contact_id, channel, identifier_type, scope, external_id,
    display_name, updated_at)
  SELECT chat_row.account_id, survivor, ch, t, s, v, display, clock_timestamp()
  FROM (VALUES (strong_type, strong_scope, strong_value), (weak_type, '', weak_value)) AS i(t, s, v)
  WHERE v IS NOT NULL
  ON CONFLICT (account_id, channel, identifier_type, scope, external_id) DO UPDATE SET
    contact_id = EXCLUDED.contact_id,
    display_name = COALESCE(EXCLUDED.display_name, messaging_identity.display_name),
    updated_at = clock_timestamp()
  WHERE messaging_identity.contact_id <> EXCLUDED.contact_id
    OR messaging_identity.display_name IS DISTINCT FROM COALESCE(EXCLUDED.display_name, messaging_identity.display_name)
    OR EXISTS (
      SELECT 1 FROM messaging_identity o
      WHERE o.contact_id = EXCLUDED.contact_id AND o.channel = EXCLUDED.channel
        AND o.identifier_type = EXCLUDED.identifier_type AND o.id <> messaging_identity.id
        AND o.updated_at >= messaging_identity.updated_at);

  -- The person's @ on the official WhatsApp: something they have, and change.
  -- It never says who they are: whoever shows it now has it.
  IF wa_username IS NOT NULL THEN
    DELETE FROM messaging_identity
    WHERE contact_id = survivor AND channel = ch AND identifier_type = 'WA_USERNAME'
      AND external_id <> wa_username;
    INSERT INTO messaging_identity (account_id, contact_id, channel, identifier_type, external_id)
    VALUES (chat_row.account_id, survivor, ch, 'WA_USERNAME', wa_username)
    ON CONFLICT (account_id, channel, identifier_type, scope, external_id) DO UPDATE SET
      contact_id = EXCLUDED.contact_id, updated_at = clock_timestamp()
    WHERE messaging_identity.contact_id <> EXCLUDED.contact_id;
  END IF;

  -- The contact's phone, when it has none and no live contact holds that
  -- number; a deleted one gives it up.
  IF calling_code IS NOT NULL AND (SELECT phone_id FROM contact WHERE id = survivor) IS NULL THEN
    INSERT INTO phone (account_id, country_code, national_number, e164, owner_type)
    VALUES (chat_row.account_id, calling_code, substr(dialable, length(calling_code) + 1), '+' || dialable, 'CONTACT')
    ON CONFLICT (account_id, owner_type, e164) DO NOTHING;
    SELECT p.id, c.id AS holder, c.deleted_at IS NOT NULL AS holder_deleted INTO phone_row
    FROM phone p LEFT JOIN contact c ON c.phone_id = p.id
    WHERE p.account_id = chat_row.account_id AND p.owner_type = 'CONTACT' AND p.e164 = '+' || dialable;
    IF phone_row.holder IS NOT NULL AND phone_row.holder_deleted THEN
      UPDATE contact SET phone_id = NULL, updated_at = now() WHERE id = phone_row.holder;
    END IF;
    IF phone_row.holder IS NULL OR phone_row.holder_deleted THEN
      UPDATE contact SET phone_id = phone_row.id, updated_at = now() WHERE id = survivor;
      changed := changed || 'phone'::text;
    END IF;
  END IF;
  -- One it had in another form, of a merge: written as it is dialed.
  IF calling_code IS NOT NULL THEN
    UPDATE phone p SET
      e164 = '+' || dialable, national_number = substr(dialable, length(calling_code) + 1), updated_at = now()
    FROM contact c
    WHERE c.id = survivor AND p.id = c.phone_id AND p.e164 <> '+' || dialable
      AND p.e164 IN (SELECT '+' || f FROM unnest(phone_forms(digits)) AS f)
      AND NOT EXISTS (
        SELECT 1 FROM phone o
        WHERE o.account_id = p.account_id AND o.owner_type = p.owner_type AND o.e164 = '+' || dialable);
  END IF;
  IF NOT is_new AND cardinality(changed) > 0 THEN
    INSERT INTO account_event (id, account_id, type, contact_id, chat_id, source, payload, occurred_at)
    VALUES (gen_random_uuid()::text, chat_row.account_id, 'contact.updated', survivor, p_chat_id,
      'system', jsonb_build_object('fields', to_jsonb(changed)), clock_timestamp());
  END IF;

  -- One live chat per contact and device.
  linked_chat_id := p_chat_id;
  IF NOT EXISTS (SELECT 1 FROM chat WHERE id = p_chat_id) THEN
    SELECT id INTO linked_chat_id FROM chat
    WHERE contact_id = survivor AND device_id = chat_row.device_id AND deleted_at IS NULL;
  ELSIF (SELECT contact_id FROM chat WHERE id = p_chat_id) IS DISTINCT FROM survivor THEN
    SELECT id INTO other FROM chat
    WHERE contact_id = survivor AND device_id = chat_row.device_id AND id <> p_chat_id
      AND deleted_at IS NULL
    FOR UPDATE;
    IF other IS NOT NULL THEN
      linked_chat_id := kept_chat(p_chat_id, other, p_chat_id);
      IF linked_chat_id = p_chat_id THEN
        PERFORM merge_person_chats(other, p_chat_id);
      ELSE
        PERFORM merge_person_chats(p_chat_id, other);
      END IF;
    END IF;
    UPDATE chat SET contact_id = survivor WHERE id = linked_chat_id;
    -- A contact that had no chat (imported, or checked while it had none)
    -- gets its photo asked for now.
    UPDATE contact SET avatar_checked_at = NULL
    WHERE id = survivor AND avatar_key IS NULL AND avatar_checked_at IS NOT NULL;
  END IF;
  linked_contact_id := survivor;
  RETURN NEXT;
END;
$function$;

-- Meta told which business a WABA is of: its people are of the business, and
-- the same id in two WABAs of it is one person. The writers of all of them wait
-- (`person_chat`).
-- The people of an account removed before this migration keep a scope nobody
-- has: nothing says which WABA or Instagram account they were of.
CREATE FUNCTION public.set_official_business(p_official_account_id text, p_business_id text) RETURNS void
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
END;
$function$;

-- The search finds the @ too.
DROP INDEX messaging_identity_search_idx;
CREATE INDEX messaging_identity_search_idx ON messaging_identity
  USING gin (account_id, external_id gin_trgm_ops)
  WHERE identifier_type IN ('PHONE', 'IG_USERNAME', 'WA_USERNAME');
