BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE quick_text ADD COLUMN deletion_id uuid, ADD COLUMN deleted_at timestamp(3);
CREATE TRIGGER quick_text_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON quick_text
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
ALTER TABLE sector ADD COLUMN deletion_id uuid, ADD COLUMN deleted_at timestamp(3), ADD COLUMN updated_at timestamp(3) NOT NULL DEFAULT now();
CREATE TRIGGER sector_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON sector
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
ALTER TABLE email_campaign ADD COLUMN deletion_id uuid, ADD COLUMN deleted_at timestamp(3);
CREATE TRIGGER email_campaign_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON email_campaign
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
ALTER TABLE knowledge_file ADD COLUMN deletion_id uuid;
CREATE TRIGGER knowledge_file_deletion_generation BEFORE UPDATE OF deleted_at,deletion_id ON knowledge_file
FOR EACH ROW EXECUTE FUNCTION crm_deletion_generation();
ALTER TABLE email_campaign ADD CONSTRAINT campaign_retired_terminal CHECK (deleted_at IS NULL OR status IN ('COMPLETED','CANCELED')) NOT VALID;
DROP INDEX quick_text_account_id_shortcut_key_key;
CREATE UNIQUE INDEX quick_text_shortcut_active ON quick_text(account_id,shortcut_key) WHERE deleted_at IS NULL;
ALTER TABLE sector DROP CONSTRAINT sector_account_id_name_key_key;
CREATE UNIQUE INDEX sector_name_active ON sector(account_id,name_key) WHERE deleted_at IS NULL;
COMMIT;
