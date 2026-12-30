BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE custom_field_template ADD COLUMN deletion_id uuid;
ALTER TABLE custom_field ADD COLUMN deletion_id uuid;
ALTER TABLE device ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid;
CREATE TRIGGER custom_field_template_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON custom_field_template
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER custom_field_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON custom_field
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER device_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON device
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();

CREATE INDEX custom_template_expiry ON custom_field_template(deleted_at,id) WHERE deletion_id IS NOT NULL;
DROP INDEX device_account_id_name_key;
CREATE UNIQUE INDEX device_account_id_name_key ON device(account_id,name) WHERE deleted_at IS NULL;

CREATE FUNCTION crm_retire_device() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  -- Lock in the same order as the channel writers. Never take ownership
  -- of an independent deletion when retiring a parent.
  PERFORM 1 FROM chat WHERE device_id=NEW.id AND account_id=NEW.account_id
    AND deleted_at IS NULL ORDER BY id FOR UPDATE;
  UPDATE chat SET deleted_at=NEW.deleted_at, deletion_id=NEW.deletion_id, updated_at=now()
    WHERE device_id=NEW.id AND account_id=NEW.account_id AND deleted_at IS NULL;
  UPDATE device_event_stream SET relayed_seq=last_seq,relayed_at=now()
    WHERE device_id=NEW.id AND relayed_seq < last_seq;
  UPDATE webhook_delivery SET status='DEAD', last_error='device_removed', updated_at=now()
    WHERE device_id=NEW.id AND status='PENDING' AND claim_id IS NULL;
  DELETE FROM device_webhook WHERE device_id=NEW.id;
  DELETE FROM manual_history_sync WHERE device_id=NEW.id;
  DELETE FROM device_whatsapp WHERE device_id=NEW.id;
  DELETE FROM device_instagram WHERE device_id=NEW.id AND account_id=NEW.account_id;
  DELETE FROM device_whatsapp_official WHERE device_id=NEW.id AND account_id=NEW.account_id;
  PERFORM live_event(NEW.account_id,'device.updated',NEW.id,NULL,NULL);
  RETURN NULL;
END $$;
CREATE TRIGGER device_retire AFTER UPDATE OF deleted_at ON device
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
EXECUTE FUNCTION crm_retire_device();

-- The FK alone permits a new chat to be attached to a retired device.
CREATE FUNCTION crm_live_channel() RETURNS trigger
LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NEW.deleted_at IS NULL THEN
    PERFORM 1 FROM device WHERE id=NEW.device_id AND account_id=NEW.account_id
      AND deleted_at IS NULL FOR SHARE;
    IF NOT FOUND THEN RAISE foreign_key_violation USING MESSAGE='inactive channel'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chat_live_channel BEFORE INSERT OR UPDATE OF device_id,deleted_at ON chat
FOR EACH ROW EXECUTE FUNCTION crm_live_channel();
COMMIT;
