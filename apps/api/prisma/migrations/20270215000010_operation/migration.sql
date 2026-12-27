CREATE TABLE operation_revision (
 account_id TEXT NOT NULL REFERENCES account(id) ON DELETE CASCADE ON UPDATE CASCADE,
 version INTEGER NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('compare','active')),
 rules JSONB NOT NULL,
 manager_token_id TEXT,
 changed_by TEXT NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (account_id, version)
);
CREATE TABLE operation_decision (
 event_id TEXT PRIMARY KEY REFERENCES account_event(id) ON DELETE CASCADE ON UPDATE CASCADE,
 account_id TEXT NOT NULL,
 revision INTEGER NOT NULL,
 mode TEXT NOT NULL,
 reason TEXT NOT NULL,
 owner TEXT,
 detail JSONB NOT NULL,
 created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX operation_decision_account_id_created_at_event_id_idx ON operation_decision(account_id,created_at,event_id);
ALTER TABLE chat ADD COLUMN routing_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deal ADD COLUMN routing_version INTEGER NOT NULL DEFAULT 0;
CREATE FUNCTION pingo_bump_routing_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.routing_version := OLD.routing_version + 1;
 RETURN NEW;
END $$;
CREATE TRIGGER chat_routing_version BEFORE UPDATE ON chat FOR EACH ROW
 WHEN (OLD.assignee_agent_id IS DISTINCT FROM NEW.assignee_agent_id OR OLD.assignee_user_id IS DISTINCT FROM NEW.assignee_user_id OR OLD.last_inbound_at IS DISTINCT FROM NEW.last_inbound_at)
 EXECUTE FUNCTION pingo_bump_routing_version();
CREATE TRIGGER deal_routing_version BEFORE UPDATE ON deal FOR EACH ROW
 WHEN (OLD.assignee_agent_id IS DISTINCT FROM NEW.assignee_agent_id OR OLD.assignee_user_id IS DISTINCT FROM NEW.assignee_user_id OR OLD.stage_id IS DISTINCT FROM NEW.stage_id OR OLD.status IS DISTINCT FROM NEW.status)
 EXECUTE FUNCTION pingo_bump_routing_version();
