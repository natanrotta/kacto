BEGIN;

-- An internal message can never enter an outbound queue or match a provider receipt.
ALTER TABLE message DROP CONSTRAINT message_outbound_chk,
  ADD CONSTRAINT message_outbound_chk CHECK (
    (type = 'INTERNAL') = (content_type IN ('note','event','deal_event')) AND (
      type = 'OUTBOUND' OR
      (type = 'INBOUND' AND status IS NULL AND source IS NULL
        AND sent_by_user_id IS NULL AND sent_by_agent_id IS NULL AND wa_message_id IS NOT NULL) OR
      (type = 'INTERNAL' AND status IS NULL AND source IS NOT DISTINCT FROM 'dashboard'
        AND sent_by_agent_id IS NULL AND wa_message_id IS NULL
        AND outgoing IS NULL AND raw IS NULL AND NOT has_media AND reply_to_message_id IS NULL)
    )
  ) NOT VALID;

-- Keep previews correct even when deleting or merging the last external message.
CREATE OR REPLACE FUNCTION public.message_sync_chat() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  "was_unread" integer := 0;
  "is_unread" integer := 0;
  "moved" boolean := TG_OP = 'DELETE';
BEGIN
  IF TG_OP <> 'INSERT' THEN
    "was_unread" := "message_is_unread"(OLD)::integer;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    "is_unread" := "message_is_unread"(NEW)::integer;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    "moved" := OLD."chat_id" <> NEW."chat_id";
  END IF;

  -- A new message, a new state, or a message that moved to another chat. The
  -- same message passes the comparison, so its new state is copied. A
  -- reaction, revoke or internal message is never the preview.
  IF TG_OP <> 'DELETE' AND NEW.type <> 'INTERNAL' AND NEW."content_type" NOT IN ('reaction', 'revoke') THEN
    UPDATE "chat"
    SET "last_message" = "message_snapshot"(NEW)
    WHERE "id" = NEW."chat_id"
      AND ("last_message" IS NULL
        OR ("last_message"->>'occurredAt', "last_message"->>'id')
          <= (to_char(NEW."occurred_at", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), NEW."id"))
      AND "last_message" IS DISTINCT FROM "message_snapshot"(NEW);
  END IF;

  IF "moved" THEN
    IF "is_unread" > 0 THEN
      UPDATE "chat" SET "unread_count" = "unread_count" + 1 WHERE "id" = NEW."chat_id";
    END IF;
    IF "was_unread" > 0 THEN
      UPDATE "chat" SET "unread_count" = GREATEST("unread_count" - 1, 0) WHERE "id" = OLD."chat_id";
    END IF;
  ELSIF "is_unread" <> "was_unread" THEN
    UPDATE "chat"
    SET "unread_count" = GREATEST("unread_count" + "is_unread" - "was_unread", 0)
    WHERE "id" = NEW."chat_id";
  END IF;

  -- The newest one left its chat: the newest of the others takes its place.
  IF "moved" THEN
    -- The lock comes first, in its own statement: the next one then sees a
    -- message that was saved while this one waited.
    PERFORM 1 FROM "chat"
    WHERE "id" = OLD."chat_id" AND "last_message"->>'id' = OLD."id"
    FOR UPDATE;

    IF FOUND THEN
      UPDATE "chat"
      SET "last_message" = (
        SELECT "message_snapshot"(m)
        FROM "message" m
        WHERE m."chat_id" = OLD."chat_id"
          AND m.type <> 'INTERNAL' AND m."content_type" NOT IN ('reaction', 'revoke')
        ORDER BY m."occurred_at" DESC, m."id" DESC
        LIMIT 1
      )
      WHERE "id" = OLD."chat_id";
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

-- Only the dashboard reads these rows. Send an id-only refresh, like a note.
CREATE FUNCTION public.append_chat_history(
  account_key text, device_key text, chat_key text, kind message_content_type, change jsonb
) RETURNS void LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE
  event_id text;
BEGIN
  INSERT INTO message (account_id, device_id, chat_id, type, content_type, source, content, occurred_at)
  VALUES (account_key, device_key, chat_key, 'INTERNAL', kind, 'dashboard',
          jsonb_build_object('event', change)::text, clock_timestamp())
  RETURNING id INTO event_id;
  PERFORM live_event(account_key, 'message.updated', device_key, chat_key, event_id);
END $$;

-- Includes releases by automation, membership removal and sector deletion.
CREATE FUNCTION public.chat_assignment_history() RETURNS trigger
LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM device WHERE id = NEW.device_id AND is_notifier) THEN
    RETURN NULL;
  END IF;
  IF (OLD.assignee_user_id, OLD.assignee_agent_id) IS DISTINCT FROM
     (NEW.assignee_user_id, NEW.assignee_agent_id) THEN
    PERFORM append_chat_history(NEW.account_id, NEW.device_id, NEW.id, 'event',
      jsonb_build_object('kind', 'assignee',
        'from', coalesce((SELECT name FROM "user" WHERE id = OLD.assignee_user_id),
                         (SELECT name FROM agent WHERE account_id = OLD.account_id AND id = OLD.assignee_agent_id)),
        'to', coalesce((SELECT name FROM "user" WHERE id = NEW.assignee_user_id),
                       (SELECT name FROM agent WHERE account_id = NEW.account_id AND id = NEW.assignee_agent_id))));
  END IF;
  IF OLD.sector_id IS DISTINCT FROM NEW.sector_id THEN
    PERFORM append_chat_history(NEW.account_id, NEW.device_id, NEW.id, 'event',
      jsonb_build_object('kind', 'sector',
        'from', (SELECT name FROM sector WHERE account_id = OLD.account_id AND id = OLD.sector_id),
        'to', (SELECT name FROM sector WHERE account_id = NEW.account_id AND id = NEW.sector_id)));
    PERFORM live_event(NEW.account_id, 'chat.updated', NEW.device_id, NEW.id, NULL);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER chat_assignment_history AFTER UPDATE OF assignee_user_id, assignee_agent_id, sector_id ON chat
FOR EACH ROW WHEN (NEW.deleted_at IS NULL AND
  (OLD.assignee_user_id, OLD.assignee_agent_id, OLD.sector_id) IS DISTINCT FROM
  (NEW.assignee_user_id, NEW.assignee_agent_id, NEW.sector_id))
EXECUTE FUNCTION public.chat_assignment_history();

-- Snapshot names once per changed deal, including transfers from removed stages.
-- Lock live chats in id order before inserting, so concurrent deletion is safe.
CREATE FUNCTION public.chat_deal_history() RETURNS trigger
LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE
  c record;
  stage_change jsonb;
  status_change jsonb;
  origin_name text;
BEGIN
  FOR c IN SELECT ch.id, ch.device_id FROM chat ch
      JOIN device d ON d.id = ch.device_id AND NOT d.is_notifier
      WHERE ch.account_id = NEW.account_id AND ch.contact_id = NEW.contact_id
        AND ch.deleted_at IS NULL AND NOT ch.is_group
      ORDER BY ch.id FOR NO KEY UPDATE OF ch
  LOOP
    IF origin_name IS NULL THEN
      SELECT name INTO origin_name FROM pipeline WHERE id = NEW.pipeline_id AND account_id = NEW.account_id;
      IF OLD.status IS DISTINCT FROM NEW.status THEN
        status_change := jsonb_build_object('kind', 'status', 'dealId', NEW.id, 'pipeline', origin_name,
          'from', OLD.status, 'to', NEW.status);
      END IF;
      IF (OLD.stage_id, OLD.pipeline_id) IS DISTINCT FROM (NEW.stage_id, NEW.pipeline_id) THEN
        stage_change := jsonb_build_object('kind', 'stage', 'dealId', NEW.id,
          'fromPipeline', (SELECT name FROM pipeline WHERE id = OLD.pipeline_id AND account_id = OLD.account_id),
          'toPipeline', origin_name,
          'from', (SELECT name FROM pipeline_stage WHERE id = OLD.stage_id AND account_id = OLD.account_id),
          'to', (SELECT name FROM pipeline_stage WHERE id = NEW.stage_id AND account_id = NEW.account_id));
      END IF;
    END IF;
    IF stage_change IS NOT NULL THEN
      PERFORM append_chat_history(NEW.account_id, c.device_id, c.id, 'deal_event', stage_change);
    END IF;
    IF status_change IS NOT NULL THEN
      PERFORM append_chat_history(NEW.account_id, c.device_id, c.id, 'deal_event', status_change);
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

CREATE TRIGGER chat_deal_history AFTER UPDATE OF status, stage_id, pipeline_id ON deal
FOR EACH ROW WHEN ((OLD.status, OLD.stage_id, OLD.pipeline_id) IS DISTINCT FROM
                   (NEW.status, NEW.stage_id, NEW.pipeline_id))
EXECUTE FUNCTION public.chat_deal_history();

COMMIT;
