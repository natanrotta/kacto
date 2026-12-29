-- Old workers know only the file column. Keep cleanup atomic on rollback.
CREATE FUNCTION clear_import_batch_map() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.batch_map := NULL;
    RETURN NEW;
END;
$$;
CREATE TRIGGER clear_import_batch_map BEFORE UPDATE OF file ON contact_import
    FOR EACH ROW WHEN (NEW.file IS NULL AND NEW.batch_map IS NOT NULL)
    EXECUTE FUNCTION clear_import_batch_map();

ALTER TABLE mail_outbox
    ADD CONSTRAINT mail_outbox_lifecycle CHECK (
        (state IN ('pending','sending') AND finished_at IS NULL AND payload IS NOT NULL)
        OR (state IN ('sent','failed','cancelled','uncertain') AND finished_at IS NOT NULL AND payload IS NULL)
    ),
    ADD CONSTRAINT mail_outbox_receipt CHECK ((state = 'sent') = (receipt IS NOT NULL)),
    ADD CONSTRAINT mail_outbox_attempts CHECK (attempts >= 0);
