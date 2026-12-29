-- Why the reply window of an Instagram chat is open, and since when. A click on
-- an ad opens it for 7 days and anything else for 24 h, so the end alone no
-- longer tells when it began.
CREATE TYPE "chat_window_source" AS ENUM ('STANDARD', 'AD');

ALTER TABLE "chat"
  ADD COLUMN "window_source" "chat_window_source",
  ADD COLUMN "window_opened_at" TIMESTAMP(3);

-- Every window until now was of 24 h. One that Meta closed early has its end
-- moved back, and the person's last message is then the later of the two.
UPDATE "chat" SET
  "window_source" = 'STANDARD',
  "window_opened_at" = GREATEST("last_inbound_at", "close_window_at" - interval '24 hours')
WHERE "type" = 'INSTAGRAM' AND "close_window_at" IS NOT NULL;

-- As before, and the window comes whole from the chat whose window ends last.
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

  DELETE FROM chat WHERE id = p_from RETURNING * INTO gone;
  -- Only now is it free: two chats cannot have one JID.
  UPDATE chat SET jid = gone.jid
  WHERE id = p_into AND gone.jid LIKE '%@lid' AND COALESCE(jid NOT LIKE '%@lid', true);
END;
$function$;
