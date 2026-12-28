ALTER TABLE account_event ADD COLUMN correlation_id TEXT;
CREATE TABLE maintenance_checkpoint (name TEXT PRIMARY KEY,completed_on DATE NOT NULL);
