-- work_id is nullable. A direct intent needs its own uniqueness rule.
CREATE UNIQUE INDEX ai_action_direct_intent_key ON ai_action(account_id,work_call)
 WHERE work_id IS NULL AND work_call LIKE 'direct:%'
 AND status IN ('EXECUTING','UNCONFIRMED','EXECUTED');
CREATE TABLE contact_import_receipt (
 import_id text NOT NULL REFERENCES contact_import(id) ON DELETE CASCADE,
 line integer NOT NULL, result jsonb NOT NULL, PRIMARY KEY(import_id,line)
);
CREATE TABLE manual_history_sync (
 device_id text PRIMARY KEY REFERENCES device(id) ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES account(id) ON DELETE CASCADE,
 id text NOT NULL UNIQUE, owner_id text NOT NULL, state jsonb NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX manual_history_sync_account ON manual_history_sync(account_id);
