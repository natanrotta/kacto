BEGIN;

-- Internal only. Never enter the external message, outbox or account event streams.
CREATE TABLE chat_note (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  account_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  author_user_id TEXT REFERENCES "user"(id) ON UPDATE CASCADE ON DELETE SET NULL,
  body VARCHAR(4096) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chat_id, device_id, account_id) REFERENCES chat(id, device_id, account_id) ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX chat_note_chat_id_created_at_id_idx ON chat_note(chat_id, created_at, id);
CREATE INDEX chat_note_author_user_id_idx ON chat_note(author_user_id);

-- One negative entry per active chat. A schedule change advances the revision
-- so a concurrent miss can never overwrite a newer invalidation.
CREATE TABLE scheduled_reply_cache (
  chat_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  revision BIGINT NOT NULL DEFAULT 0,
  empty_until TIMESTAMPTZ(3),
  FOREIGN KEY (chat_id) REFERENCES chat(id) ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE FUNCTION public.invalidate_reply_cache() RETURNS trigger
LANGUAGE plpgsql SET search_path TO public AS $$
BEGIN
  INSERT INTO scheduled_reply_cache (chat_id, account_id, revision)
    VALUES (NEW.chat_id, NEW.account_id, 1)
    ON CONFLICT (chat_id) DO UPDATE
      SET empty_until = NULL, revision = scheduled_reply_cache.revision + 1;
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.body IS DISTINCT FROM OLD.body OR NEW.scheduled_at IS DISTINCT FROM OLD.scheduled_at
     OR NEW.cancel_on_reply IS DISTINCT FROM OLD.cancel_on_reply THEN
    PERFORM live_event(NEW.account_id, 'schedule.updated', NEW.device_id, NEW.chat_id, NULL);
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER scheduled_reply_invalidate AFTER INSERT OR UPDATE OF
  status, cancel_on_reply, claimed_at, scheduled_at, body, chat_id ON scheduled_message
  FOR EACH ROW EXECUTE FUNCTION public.invalidate_reply_cache();

-- Gate the existing atomic cancellation and audit trigger for all channels.
-- A hit reads only the primary key of the cache, without renewing the TTL.
CREATE FUNCTION public.needs_reply_cancel(tenant TEXT, conversation TEXT) RETURNS boolean
LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE
  cached scheduled_reply_cache%ROWTYPE;
BEGIN
  IF conversation IS NULL THEN RETURN false; END IF;
  SELECT * INTO cached FROM scheduled_reply_cache
    WHERE chat_id = conversation AND account_id = tenant;
  IF cached.empty_until > statement_timestamp() THEN RETURN false; END IF;

  IF EXISTS (SELECT 1 FROM scheduled_message
      WHERE account_id = tenant AND chat_id = conversation
        AND status = 'SCHEDULED' AND cancel_on_reply AND claimed_at IS NULL)
  THEN RETURN true; END IF;

  INSERT INTO scheduled_reply_cache (chat_id, account_id, empty_until)
    SELECT id, account_id, statement_timestamp() + interval '5 minutes'
    FROM chat WHERE id = conversation AND account_id = tenant
    ON CONFLICT (chat_id) DO UPDATE SET empty_until = EXCLUDED.empty_until
      WHERE scheduled_reply_cache.revision = cached.revision;
  RETURN false;
END $$;

CREATE OR REPLACE TRIGGER scheduled_message_reply AFTER INSERT ON account_event
  FOR EACH ROW WHEN (CASE WHEN NEW.type = 'chat.message_received'
    THEN public.needs_reply_cancel(NEW.account_id, NEW.chat_id) ELSE false END)
  EXECUTE FUNCTION public.cancel_scheduled_on_reply();

COMMIT;
