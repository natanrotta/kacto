-- Expand before deploying the new readers. Existing tombstones keep a NULL
-- generation: their origin and the completeness of their children are unknown.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE contact ADD COLUMN deletion_id uuid;
ALTER TABLE chat ADD COLUMN deletion_id uuid;
ALTER TABLE deal ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid;
ALTER TABLE deal ADD CONSTRAINT deal_deletion_pair
    CHECK ((deleted_at IS NULL) = (deletion_id IS NULL)) NOT VALID;

-- A restore followed by another deletion must never claim old children.
CREATE FUNCTION crm_deletion_generation() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.deleted_at IS NULL THEN
    NEW.deletion_id := NULL;
  ELSIF OLD.deleted_at IS NULL THEN
    NEW.deletion_id := COALESCE(NEW.deletion_id, gen_random_uuid());
  ELSE
    NEW.deletion_id := OLD.deletion_id;
    NEW.deleted_at := OLD.deleted_at;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER contact_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON contact
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER chat_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON chat
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER deal_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON deal
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();

-- Preserve the existing lock order and merge behavior. Only a true merge
-- copies and reconciles answers. A deletion must keep the original answers.
DROP TRIGGER contact_custom_fields ON contact;
CREATE TRIGGER contact_custom_fields AFTER UPDATE OF deleted_at ON contact
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL AND NEW.merged_into_id IS NOT NULL)
EXECUTE FUNCTION contact_custom_fields();

CREATE OR REPLACE FUNCTION contact_deals() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.merged_into_id IS NOT NULL THEN
    PERFORM 1 FROM contact
      WHERE id = NEW.merged_into_id AND account_id = NEW.account_id AND deleted_at IS NULL
      FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Inactive merge target' USING ERRCODE = '40001';
    END IF;
    UPDATE deal SET contact_id = NEW.merged_into_id, updated_at = now()
      WHERE contact_id = NEW.id AND account_id = NEW.account_id;
  ELSE
    UPDATE deal SET deleted_at = NEW.deleted_at, deletion_id = NEW.deletion_id, updated_at = now()
      WHERE account_id = NEW.account_id AND contact_id = NEW.id AND deleted_at IS NULL;
  END IF;
  RETURN NULL;
END $$;

-- Do not revive unsent messages on restoration. A row already claimed by the
-- connector needs the pre-send check or a receipt, never a blind resend.
CREATE FUNCTION crm_cancel_pending_chat() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.type <> 'WHATSAPP' THEN RETURN NULL; END IF;
  WITH cancelled AS (
    UPDATE message SET status = 'FAILED', failed_at = now(),
      updated_at = now(), error_reason = 'recipient_unavailable'
      WHERE account_id = NEW.account_id AND device_id = NEW.device_id AND chat_id = NEW.id
        AND type = 'OUTBOUND' AND status = 'PENDING' AND outgoing IS NOT NULL
      RETURNING id
  ), advanced AS (
    INSERT INTO device_event_stream (device_id, last_seq)
      SELECT NEW.device_id, count(*)::int FROM cancelled HAVING count(*) > 0
    ON CONFLICT (device_id) DO UPDATE
      SET last_seq = device_event_stream.last_seq + EXCLUDED.last_seq
    RETURNING last_seq
  )
  INSERT INTO device_event (device_id, seq, type, payload)
    SELECT NEW.device_id, last_seq - row_number() OVER (ORDER BY id DESC) + 1,
      'message.status', jsonb_build_object('outboxId', id, 'status', 'FAILED', 'reason', 'recipient_unavailable')
      FROM cancelled CROSS JOIN advanced;
  IF FOUND THEN PERFORM pg_notify('device_events', NEW.device_id); END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER chat_cancel_pending AFTER UPDATE OF deleted_at ON chat
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
EXECUTE FUNCTION crm_cancel_pending_chat();

-- Structural transfers may still need to move an archived row to preserve
-- the foreign key to its stage. That is not a new commercial change.
DROP TRIGGER chat_deal_history ON deal;
CREATE TRIGGER chat_deal_history AFTER UPDATE OF status, stage_id, pipeline_id ON deal
FOR EACH ROW WHEN (NEW.deleted_at IS NULL AND OLD.deleted_at IS NULL AND
  (OLD.status, OLD.stage_id, OLD.pipeline_id) IS DISTINCT FROM
  (NEW.status, NEW.stage_id, NEW.pipeline_id))
EXECUTE FUNCTION public.chat_deal_history();

-- Send a single invalidation per pipeline. Stage moves affect both ends,
-- while changes of visibility invalidate the entire board.
CREATE OR REPLACE FUNCTION deal_updated_live() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM pg_notify('live_events',
    CASE WHEN bool_or(c.visibility_changed) THEN
      json_build_object('a', c.account_id, 't', 'deal.updated', 'p', c.pipeline_id)
    ELSE
      json_build_object('a', c.account_id, 't', 'deal.updated', 'p', c.pipeline_id,
        'stages', array_agg(DISTINCT c.stage_id ORDER BY c.stage_id))
    END::text)
  FROM (
    SELECT side.*, oldrow.deleted_at IS DISTINCT FROM newrow.deleted_at AS visibility_changed
    FROM previous oldrow JOIN changed newrow ON newrow.id=oldrow.id
    CROSS JOIN LATERAL (VALUES (oldrow.account_id, oldrow.pipeline_id, oldrow.stage_id),
                               (newrow.account_id, newrow.pipeline_id, newrow.stage_id))
      AS side(account_id,pipeline_id,stage_id)
    WHERE oldrow.deleted_at IS NULL OR newrow.deleted_at IS NULL
  ) c
  GROUP BY c.account_id,c.pipeline_id;
  RETURN NULL;
END $$;
COMMIT;
