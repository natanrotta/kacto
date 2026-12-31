BEGIN;

-- An internal message can never enter an outbound queue or match a provider receipt.
ALTER TABLE message DROP CONSTRAINT message_outbound_chk,
  ADD CONSTRAINT message_outbound_chk CHECK (
    (type = 'INTERNAL') = (content_type = 'note') AND (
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
  -- reaction, revoke or internal note is never the preview.
  IF TG_OP <> 'DELETE' AND NEW."content_type" NOT IN ('reaction', 'revoke', 'note') THEN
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
          AND m."content_type" NOT IN ('reaction', 'revoke', 'note')
        ORDER BY m."occurred_at" DESC, m."id" DESC
        LIMIT 1
      )
      WHERE "id" = OLD."chat_id";
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.message_chat_started() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  c record;
BEGIN
  IF NEW.type = 'INTERNAL' THEN RETURN NULL; END IF;
  SELECT contact_id, is_group, type, assignee_user_id, assignee_agent_id INTO c
  FROM chat WHERE id = NEW.chat_id;
  IF c.contact_id IS NULL OR c.is_group THEN
    RETURN NULL;
  END IF;
  IF EXISTS (SELECT 1 FROM message WHERE chat_id = NEW.chat_id AND type <> 'INTERNAL' AND id <> NEW.id) THEN
    RETURN NULL;
  END IF;
  -- The notifier of the AI actions talks to who approves: no conversation of
  -- the account.
  IF EXISTS (SELECT 1 FROM device WHERE id = NEW.device_id AND is_notifier) THEN
    RETURN NULL;
  END IF;
  INSERT INTO account_event (id, account_id, type, deal_id, pipeline_id, contact_id, chat_id,
    actor_user_id, actor_agent_id, source, batch_id, assignee_user_id, assignee_agent_id,
    payload, occurred_at)
  SELECT gen_random_uuid()::text, NEW.account_id, 'chat.started', d.id, d.pipeline_id,
         c.contact_id, NEW.chat_id,
         CASE WHEN NEW.sent_by_agent_id IS NULL THEN NEW.sent_by_user_id END,
         NEW.sent_by_agent_id,
         CASE WHEN NEW.source::text IN ('dashboard', 'mcp', 'api') THEN NEW.source::text ELSE 'system' END,
         NEW.id,
         CASE WHEN d.id IS NULL THEN c.assignee_user_id ELSE d.assignee_user_id END,
         CASE WHEN d.id IS NULL THEN c.assignee_agent_id ELSE d.assignee_agent_id END,
         jsonb_build_object(
           'by', CASE WHEN NEW.type = 'INBOUND' THEN 'contact'
                      WHEN NEW.sent_by_agent_id IS NOT NULL THEN 'agent'
                      WHEN NEW.sent_by_user_id IS NOT NULL THEN 'user'
                      ELSE 'device' END,
           'channel', c.type::text,
           'chatId', NEW.chat_id,
           'deviceId', NEW.device_id,
           'isGroup', false),
         NEW.occurred_at
    FROM (SELECT 1) AS one
    LEFT JOIN deal d
      ON d.contact_id = c.contact_id AND d.account_id = NEW.account_id AND d.status = 'OPEN';
  RETURN NULL;
END $$;

-- Never announce a note as a provider send. An inbox-only update patches the
-- message by id, including edits and removals below the first page.
CREATE OR REPLACE TRIGGER message_live_created AFTER INSERT ON message
  FOR EACH ROW WHEN (NEW.type <> 'INTERNAL') EXECUTE FUNCTION public.message_live();
CREATE OR REPLACE TRIGGER message_live_updated AFTER UPDATE OF status, content, content_type, edited_at, deleted_at, media_status ON message
  FOR EACH ROW WHEN (NEW.type <> 'INTERNAL' AND (
    OLD.status IS DISTINCT FROM NEW.status OR OLD.content IS DISTINCT FROM NEW.content OR
    OLD.content_type IS DISTINCT FROM NEW.content_type OR OLD.edited_at IS DISTINCT FROM NEW.edited_at OR
    OLD.deleted_at IS DISTINCT FROM NEW.deleted_at OR OLD.media_status IS DISTINCT FROM NEW.media_status))
  EXECUTE FUNCTION public.message_live();

-- Preserve notes from the intermediate development preview, when present.
DO $$
BEGIN
  IF to_regclass('public.chat_note') IS NOT NULL THEN
    INSERT INTO message (id, account_id, device_id, chat_id, type, content_type, content,
      source, sent_by_user_id, sender_name, occurred_at, created_at, updated_at)
    SELECT n.id, n.account_id, n.device_id, n.chat_id, 'INTERNAL', 'note',
      jsonb_build_object('text', n.body)::text, 'dashboard', n.author_user_id, u.name,
      n.created_at, n.created_at, n.created_at
    FROM chat_note n JOIN chat c ON c.id=n.chat_id AND c.deleted_at IS NULL
      LEFT JOIN "user" u ON u.id=n.author_user_id;
    DROP TABLE chat_note;
  END IF;
END $$;

COMMIT;
