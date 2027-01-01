BEGIN;
SET LOCAL lock_timeout='5s';

-- For chats closed before this migration, do not treat a replay of the
-- previous backlog as a new customer request.
ALTER TABLE chat ADD COLUMN service_changed_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Keep the boundary correct for old and new dashboard writers during deploys.
CREATE FUNCTION mark_service_change() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.service_changed_at := clock_timestamp();
  RETURN NEW;
END $$;

CREATE TRIGGER chat_mark_service_change BEFORE UPDATE OF service_closed ON chat
FOR EACH ROW WHEN (OLD.service_closed IS DISTINCT FROM NEW.service_closed)
EXECUTE FUNCTION mark_service_change();

-- All three inbox writers use message, including the QR connector. Its
-- historical deliveries arrive with read_at already set. A conflict under
-- review is being recovered into the timeline, not delivered live.
CREATE FUNCTION reopen_customer_service() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  UPDATE chat c SET service_closed=false
    WHERE c.id=NEW.chat_id AND c.account_id=NEW.account_id AND c.device_id=NEW.device_id
      AND c.service_closed AND c.deleted_at IS NULL AND NOT c.is_group
      AND NEW.occurred_at >= CASE
        -- WhatsApp reports seconds. A live reply in the closing second
        -- must not disappear from the open queue.
        WHEN c.type IN ('WHATSAPP','WHATSAPP_OFFICIAL') AND NEW.occurred_at=date_trunc('second',NEW.occurred_at)
          THEN date_trunc('second',c.service_changed_at)
        ELSE c.service_changed_at END
      AND NOT EXISTS (SELECT FROM inbound_review r WHERE r.account_id=c.account_id
        AND r.device_id=c.device_id AND r.external_id=NEW.wa_message_id);
  IF FOUND THEN
    INSERT INTO chat_history_pending(account_id,device_id,chat_id,kind,change)
      VALUES (NEW.account_id,NEW.device_id,NEW.chat_id,'event',
        jsonb_build_object('kind','service','from','closed','to','open'));
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER message_reopen_service AFTER INSERT ON message
FOR EACH ROW WHEN (NEW.type='INBOUND' AND NEW.read_at IS NULL
  AND NEW.content_type NOT IN ('reaction','revoke','system','comment','mention')
  AND NEW.wa_message_id NOT LIKE 'comment:%' AND NEW.wa_message_id NOT LIKE 'mention:%')
EXECUTE FUNCTION reopen_customer_service();
COMMIT;
