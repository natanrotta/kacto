BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE pipeline ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid;
ALTER TABLE pipeline_group ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid,
  ADD CONSTRAINT pipeline_default_live CHECK (NOT is_default OR deleted_at IS NULL);
ALTER TABLE pipeline_stage ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid,
  ADD CONSTRAINT pipeline_builtin_live CHECK (kind='CUSTOM' OR deleted_at IS NULL);

CREATE TRIGGER pipeline_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON pipeline
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER pipeline_group_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON pipeline_group
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER pipeline_stage_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON pipeline_stage
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();

DROP INDEX pipeline_group_name_key;
CREATE UNIQUE INDEX pipeline_group_name_key ON pipeline_group(account_id,lower(name)) WHERE deleted_at IS NULL;
DROP INDEX pipeline_name_key;
CREATE UNIQUE INDEX pipeline_name_key ON pipeline(account_id,lower(name)) WHERE deleted_at IS NULL;

-- Interlock the live child with parent retirement. Existing foreign keys
-- still protect the original rows for restoration and physical retention.
CREATE FUNCTION crm_live_group() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM pipeline_group WHERE id=NEW.group_id AND account_id=NEW.account_id
      AND deleted_at IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE foreign_key_violation USING MESSAGE='inactive pipeline group'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER pipeline_live_group BEFORE INSERT OR UPDATE OF group_id ON pipeline
FOR EACH ROW EXECUTE FUNCTION crm_live_group();

CREATE FUNCTION crm_retire_pipeline() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  UPDATE pipeline_webhook SET is_active=false, updated_at=now()
    WHERE account_id=NEW.account_id AND pipeline_id=NEW.id AND is_active;
  UPDATE deal SET deleted_at=NEW.deleted_at, deletion_id=NEW.deletion_id, updated_at=now()
    WHERE account_id=NEW.account_id AND pipeline_id=NEW.id AND deleted_at IS NULL;
  RETURN NULL;
END $$;
CREATE TRIGGER pipeline_retire AFTER UPDATE OF deleted_at ON pipeline
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
EXECUTE FUNCTION crm_retire_pipeline();
COMMIT;
