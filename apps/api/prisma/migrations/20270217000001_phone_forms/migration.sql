-- One key to compare phones by. WhatsApp and Meta may name a Brazilian mobile
-- without its ninth digit, and a Mexican one with a 1 after the 52: a person
-- could be two contacts. Phones are compared by the form that is dialed, and
-- the contact's phone is stored in it. What a channel said stays as it said
-- it (`messaging_identity`): that is where messages are sent.
-- `src/shared/util/phone-forms.ts` has the same rules, tested together.

-- Only 6 to 9 after the ninth digit: before it existed, the others were
-- landlines, so without the 9 they would be somebody else's number.
CREATE FUNCTION public.phone_dialable(p_digits text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $function$
  SELECT CASE
    WHEN p_digits ~ '^55[1-9][1-9][6-9][0-9]{7}$' THEN left(p_digits, 4) || '9' || substr(p_digits, 5)
    WHEN p_digits ~ '^521[0-9]{10}$' THEN '52' || substr(p_digits, 4)
    ELSE p_digits END;
$function$;

-- Every form a channel may give for the same phone, the dialed one first.
CREATE FUNCTION public.phone_forms(p_digits text) RETURNS text[]
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN d ~ '^55[1-9][1-9]9[6-9][0-9]{7}$' THEN ARRAY[d, left(d, 4) || substr(d, 6)]
    WHEN d ~ '^52[0-9]{10}$' THEN ARRAY[d, '521' || substr(d, 3)]
    ELSE ARRAY[d] END
  FROM (SELECT phone_dialable(p_digits)) AS f(d);
$function$;

CREATE OR REPLACE FUNCTION public.person_live_contacts(p_account_id text, p_channel messaging_channel, p_strong_type messaging_identifier_type, p_strong_scope text, p_strong text, p_weak_type messaging_identifier_type, p_weak text, p_digits text)
 RETURNS TABLE(strong_contact text, weak_contact text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  SELECT i.contact_id INTO strong_contact FROM messaging_identity i
  JOIN contact c ON c.id = i.contact_id AND c.deleted_at IS NULL
  WHERE i.account_id = p_account_id AND i.channel = p_channel
    AND i.identifier_type = p_strong_type AND i.scope = p_strong_scope
    AND i.external_id = p_strong;
  SELECT i.contact_id INTO weak_contact FROM messaging_identity i
  JOIN contact c ON c.id = i.contact_id AND c.deleted_at IS NULL
  WHERE i.account_id = p_account_id AND i.channel = p_channel
    AND i.identifier_type = p_weak_type AND i.scope = ''
    AND i.external_id = ANY(CASE WHEN p_weak_type = 'PHONE' THEN phone_forms(p_weak) ELSE ARRAY[p_weak] END)
  ORDER BY i.external_id = p_weak DESC, i.external_id
  LIMIT 1;
  IF weak_contact IS NULL AND p_weak_type = 'PHONE' AND contact_phone_code(p_digits) IS NOT NULL THEN
    SELECT c.id INTO weak_contact
    FROM phone p JOIN contact c ON c.phone_id = p.id
    WHERE p.account_id = p_account_id AND p.owner_type = 'CONTACT'
      AND p.e164 IN (SELECT '+' || f FROM unnest(phone_forms(p_digits)) AS f) AND c.deleted_at IS NULL
    ORDER BY p.e164 = '+' || phone_dialable(p_digits) DESC
    LIMIT 1;
  END IF;
  IF weak_contact IS DISTINCT FROM strong_contact AND p_strong IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM messaging_identity
      WHERE contact_id = weak_contact AND channel = p_channel AND identifier_type = p_strong_type
        AND (scope = p_strong_scope OR p_weak_type = 'IG_USERNAME') AND external_id <> p_strong)
    AND NOT EXISTS (
      SELECT 1 FROM messaging_identity
      WHERE contact_id = weak_contact AND channel = p_channel AND identifier_type = p_strong_type
        AND scope = p_strong_scope AND external_id = p_strong)
  THEN
    weak_contact := NULL;
  END IF;
  RETURN NEXT;
END;
$function$;

CREATE OR REPLACE FUNCTION public.person_deleted_contacts(p_account_id text, p_channel messaging_channel, p_strong_type messaging_identifier_type, p_strong_scope text, p_strong text, p_weak_type messaging_identifier_type, p_weak text, p_digits text)
 RETURNS TABLE(contact_id text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT i.contact_id FROM messaging_identity i
  JOIN contact c ON c.id = i.contact_id AND c.deleted_at IS NOT NULL AND c.merged_into_id IS NULL
  WHERE i.account_id = p_account_id AND i.channel = p_channel
    AND ((i.identifier_type = p_strong_type AND i.scope = p_strong_scope AND i.external_id = p_strong)
      OR (i.identifier_type = p_weak_type AND i.scope = ''
        AND i.external_id = ANY(CASE WHEN p_weak_type = 'PHONE' THEN phone_forms(p_weak) ELSE ARRAY[p_weak] END)))
  UNION
  SELECT c.id FROM phone p JOIN contact c ON c.phone_id = p.id
  WHERE p_weak_type = 'PHONE' AND p.account_id = p_account_id AND p.owner_type = 'CONTACT'
    AND p.e164 IN (SELECT '+' || f FROM unnest(phone_forms(p_digits)) AS f) AND c.deleted_at IS NOT NULL AND c.merged_into_id IS NULL;
$function$;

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
  SELECT d.id, d.account_id, d.type, o.official_account_id INTO dev
  FROM device d LEFT JOIN device_whatsapp_official o ON o.device_id = d.id
  WHERE d.id = p_device_id;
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
      strong_scope := dev.official_account_id;
    ELSE
      strong_type := 'IGSID'; weak_type := 'IG_USERNAME';
      strong_value := NULLIF(btrim(p_igsid), '');
      weak_value := NULLIF(lower(btrim(p_username)), '');
      strong_scope := p_device_id;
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

CREATE OR REPLACE FUNCTION public.release_deleted_chats(p_device_id text, p_jid text, p_phone text, p_bsuid text, p_igsid text, p_username text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO 'public'
AS $function$
  WITH k AS (
    SELECT d.id AS device_id, d.account_id, chat_channel(d.type) AS channel,
      NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '') AS digits,
      CASE WHEN p_jid LIKE '%@lid' THEN split_part(p_jid, '@', 1) END AS lid,
      NULLIF(lower(btrim(p_username)), '') AS username
    FROM device d WHERE d.id = p_device_id AND d.type = 'WHATSAPP'
  ), holders AS (
    SELECT i.contact_id FROM messaging_identity i, k
    WHERE i.account_id = k.account_id AND i.channel = k.channel
      AND ((i.identifier_type = 'LID' AND i.external_id = k.lid)
        OR (i.identifier_type = 'PHONE' AND i.external_id = ANY(phone_forms(k.digits))))
    UNION
    SELECT c.id FROM phone p JOIN contact c ON c.phone_id = p.id, k
    WHERE p.account_id = k.account_id AND p.owner_type = 'CONTACT'
      AND p.e164 IN (SELECT '+' || f FROM unnest(phone_forms(k.digits)) AS f)
  ), gone AS (
    SELECT c.id FROM chat c, k
    WHERE c.device_id = k.device_id AND c.deleted_at IS NOT NULL AND c.jid IS NOT NULL
      AND (c.jid = p_jid
        OR c.jid IN (SELECT f || '@s.whatsapp.net' FROM unnest(phone_forms(k.digits)) AS f)
        OR c.contact_id IN (SELECT contact_id FROM holders))
    ORDER BY c.id
    FOR UPDATE OF c)
  UPDATE chat SET jid = NULL, updated_at = now()
  FROM gone WHERE chat.id = gone.id;
$function$;

CREATE OR REPLACE FUNCTION public.lock_person_keys(p_account_id text, p_channel messaging_channel, p_strong_type messaging_identifier_type, p_strong_scope text, p_strong text, p_previous_bsuid text, p_weak_type messaging_identifier_type, p_weak text, p_digits text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  lock_key text;
BEGIN
  FOR lock_key IN
    SELECT k FROM unnest(ARRAY[
      CASE WHEN p_strong IS NOT NULL THEN
        concat_ws(':', 'contact-identity', p_account_id, p_channel, p_strong_type, p_strong_scope, p_strong) END,
      CASE WHEN p_previous_bsuid IS NOT NULL AND p_strong_type = 'BSUID' THEN
        concat_ws(':', 'contact-identity', p_account_id, p_channel, p_strong_type, p_strong_scope, p_previous_bsuid) END,
      CASE WHEN p_weak IS NOT NULL THEN
        concat_ws(':', 'contact-identity', p_account_id, p_channel, p_weak_type, '',
          CASE WHEN p_weak_type = 'PHONE' THEN phone_dialable(p_weak) ELSE p_weak END) END,
      CASE WHEN p_weak_type = 'PHONE' AND contact_phone_code(p_digits) IS NOT NULL THEN
        concat_ws(':', 'contact-phone', p_account_id, phone_dialable(p_digits)) END
    ]) AS k
    WHERE k IS NOT NULL
    ORDER BY k
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(lock_key, 0));
  END LOOP;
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
      strong_scope := NULL;
      SELECT official_account_id INTO strong_scope
      FROM device_whatsapp_official WHERE device_id = chat_row.device_id;
      IF strong_scope IS NULL THEN
        RETURN QUERY SELECT NULL::text, p_chat_id;
        RETURN;
      END IF;
    WHEN 'INSTAGRAM' THEN
      ch := 'INSTAGRAM'; strong_type := 'IGSID'; weak_type := 'IG_USERNAME';
      strong_value := NULLIF(btrim(p_igsid), '');
      weak_value := NULLIF(lower(btrim(p_username)), '');
      strong_scope := chat_row.device_id;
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
    WHEN weak_value IS NOT NULL THEN '@' || weak_value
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

-- Contacts whose phone a channel gave in another form. One whose dialed form
-- is already of another contact stays as it is: the two become one when the
-- person writes again (`resolve_chat_contact`).
--
-- First, a dialed form that only a deleted contact (or nobody) has is given up
-- to the live contact with the other form, as `resolve_chat_contact` does.
WITH taken AS (
  SELECT o.id FROM phone p
  JOIN contact live ON live.phone_id = p.id AND live.deleted_at IS NULL
  JOIN phone o ON o.account_id = p.account_id AND o.owner_type = p.owner_type
    AND o.e164 = '+' || phone_dialable(substr(p.e164, 2)) AND o.id <> p.id
  WHERE p.owner_type = 'CONTACT'
    AND phone_dialable(substr(p.e164, 2)) <> substr(p.e164, 2)
    AND NOT EXISTS (SELECT 1 FROM contact h WHERE h.phone_id = o.id AND h.deleted_at IS NULL)
)
UPDATE contact SET phone_id = NULL WHERE phone_id IN (SELECT id FROM taken);
DELETE FROM phone o
WHERE o.owner_type = 'CONTACT'
  AND NOT EXISTS (SELECT 1 FROM contact h WHERE h.phone_id = o.id)
  AND EXISTS (
    SELECT 1 FROM phone p JOIN contact live ON live.phone_id = p.id AND live.deleted_at IS NULL
    WHERE p.account_id = o.account_id AND p.owner_type = o.owner_type AND p.id <> o.id
      AND '+' || phone_dialable(substr(p.e164, 2)) = o.e164);

UPDATE phone p SET
  e164 = '+' || phone_dialable(substr(p.e164, 2)),
  national_number = substr(phone_dialable(substr(p.e164, 2)), length(p.country_code) + 1),
  updated_at = now()
WHERE p.owner_type = 'CONTACT'
  AND phone_dialable(substr(p.e164, 2)) <> substr(p.e164, 2)
  AND NOT EXISTS (
    SELECT 1 FROM phone o
    WHERE o.account_id = p.account_id AND o.owner_type = p.owner_type
      AND o.e164 = '+' || phone_dialable(substr(p.e164, 2)));
