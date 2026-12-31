BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE tag ADD COLUMN deleted_at timestamp(3), ADD COLUMN deletion_id uuid;
ALTER TABLE agent ADD COLUMN deletion_id uuid;
ALTER TABLE email_template ADD COLUMN deletion_id uuid;
CREATE TRIGGER tag_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON tag
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER agent_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON agent
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
CREATE TRIGGER email_template_deletion_generation BEFORE UPDATE OF deleted_at, deletion_id ON email_template
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();

-- Protect a stale link submitted between the catalog read and the write.
-- Lock each distinct tag only once, even for a thousand new links.
CREATE FUNCTION crm_check_tag_links() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE expected bigint; present bigint;
BEGIN
  SELECT count(*) INTO expected FROM (SELECT DISTINCT account_id,tag_id FROM inserted) s;
  SELECT count(*) INTO present FROM (
    SELECT t.id FROM tag t JOIN (SELECT DISTINCT account_id,tag_id FROM inserted) s
      ON t.id=s.tag_id AND t.account_id=s.account_id
    WHERE t.deleted_at IS NULL ORDER BY t.id FOR SHARE OF t
  ) held;
  IF present<>expected THEN RAISE foreign_key_violation USING MESSAGE='tag unavailable'; END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER contact_tag_active AFTER INSERT ON contact_tag
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION crm_check_tag_links();
CREATE TRIGGER deal_tag_active AFTER INSERT ON deal_tag
REFERENCING NEW TABLE AS inserted FOR EACH STATEMENT EXECUTE FUNCTION crm_check_tag_links();
CREATE FUNCTION crm_retire_agent() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.active:=false;
  NEW.response_webhook_secret:=NULL;
  NEW.response_webhook_url:=NULL;
  NEW.hears_unassigned:=false;
  UPDATE api_token SET agent_ids=array_remove(agent_ids,NEW.id)
    WHERE account_id=NEW.account_id AND NEW.id=ANY(agent_ids);
  DELETE FROM oauth_grant WHERE account_id=NEW.account_id AND agent_id=NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER crm_retire_agent BEFORE UPDATE OF deleted_at ON agent
FOR EACH ROW WHEN (OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL)
EXECUTE FUNCTION crm_retire_agent();
COMMIT;
