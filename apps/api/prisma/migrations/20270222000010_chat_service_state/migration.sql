BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE chat ADD COLUMN service_closed boolean NOT NULL DEFAULT false;
CREATE TRIGGER chat_service_live AFTER UPDATE OF service_closed ON chat FOR EACH ROW
 WHEN (OLD.service_closed IS DISTINCT FROM NEW.service_closed) EXECUTE FUNCTION chat_live();

-- This private journal has no public webhook consumer. The projection and
-- its receipt are committed together, and deleting a chat drops pending rows.
CREATE TABLE chat_history_pending(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 account_id text NOT NULL,
 chat_id text NOT NULL,
 device_id text NOT NULL,
 actor_id text,
 kind message_content_type NOT NULL CHECK(kind IN ('event','deal_event')),
 change jsonb NOT NULL,
 occurred_at timestamp(3) NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(chat_id,device_id,account_id) REFERENCES chat(id,device_id,account_id) ON DELETE CASCADE
);
CREATE INDEX chat_history_pending_chat ON chat_history_pending(chat_id,id);
COMMIT;
