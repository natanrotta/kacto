BEGIN;
SET LOCAL lock_timeout='5s';

-- Sent messages can outlive either the contact or the campaign.
CREATE FUNCTION retain_unsubscribe_link() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  INSERT INTO email_unsubscribe_reference(recipient_id,account_id,email)
    SELECT OLD.id,id,OLD.email FROM account WHERE id=OLD.account_id
    ON CONFLICT DO NOTHING;
  RETURN OLD;
END $$;
CREATE TRIGGER retain_unsubscribe_link BEFORE DELETE ON email_campaign_recipient
 FOR EACH ROW WHEN (OLD.sent_at IS NOT NULL AND OLD.unsubscribed_at IS NULL)
 EXECUTE FUNCTION retain_unsubscribe_link();

-- Channel reconciliation and dashboard merges use the same transition.
CREATE FUNCTION move_secondary_identity() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  UPDATE contact_secondary_identity SET contact_id=NEW.merged_into_id
    WHERE account_id=NEW.account_id AND contact_id=NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER move_secondary_identity AFTER UPDATE OF merged_into_id ON contact
 FOR EACH ROW WHEN (NEW.merged_into_id IS NOT NULL AND NEW.merged_into_id IS DISTINCT FROM OLD.merged_into_id)
 EXECUTE FUNCTION move_secondary_identity();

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
  UPDATE chat_history_pending SET chat_id = p_into WHERE chat_id = p_from;
  UPDATE deal_timeline SET chat_id = p_into WHERE chat_id = p_from;
  DELETE FROM chat WHERE id = p_from RETURNING * INTO gone;
  -- Only now is it free: two chats cannot have one JID.
  UPDATE chat SET jid = gone.jid
  WHERE id = p_into AND gone.jid LIKE '%@lid' AND COALESCE(jid NOT LIKE '%@lid', true);
END;
$function$;
COMMIT;
