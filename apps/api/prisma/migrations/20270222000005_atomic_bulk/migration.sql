BEGIN;
SET LOCAL lock_timeout='5s';
-- Drain legacy checkpoints first. A partly applied operation cannot be
-- presented as an atomic operation, or safely replayed as one.
LOCK TABLE bulk_operation IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM bulk_operation WHERE finished_at IS NULL) THEN
    RAISE EXCEPTION 'Drain legacy bulk operations before the atomic cutover';
  END IF;
END $$;
ALTER TABLE bulk_operation ADD COLUMN intent text, ADD COLUMN fingerprint text,
  ADD COLUMN selection_version text, ADD COLUMN prepared integer NOT NULL DEFAULT 0,
  ADD COLUMN cancelled_at timestamp(3), ADD COLUMN dead_at timestamp(3),
  ADD COLUMN last_turn_at timestamp(3),
  ADD CONSTRAINT bulk_prepared_bounds CHECK (prepared BETWEEN 0 AND total) NOT VALID,
  ADD CONSTRAINT bulk_live_limit CHECK (finished_at IS NOT NULL OR total BETWEEN 1 AND 1000) NOT VALID;
CREATE UNIQUE INDEX bulk_operation_account_id_intent_key ON bulk_operation(account_id,intent);
CREATE UNIQUE INDEX bulk_operation_id_account_id_key ON bulk_operation(id,account_id);
CREATE INDEX bulk_due_idx ON bulk_operation(retry_at,last_turn_at,account_id) WHERE finished_at IS NULL;
CREATE INDEX bulk_first_idx ON bulk_operation(account_id,created_at,ordinal,id) WHERE finished_at IS NULL;

CREATE TABLE bulk_seen (
  operation_id text NOT NULL,
  account_id text NOT NULL,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  seen_at timestamp(3) NOT NULL DEFAULT now(),
  PRIMARY KEY(operation_id,user_id),
  FOREIGN KEY(operation_id,account_id) REFERENCES bulk_operation(id,account_id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE bulk_attempt (
  operation_id text NOT NULL,
  account_id text NOT NULL,
  attempt integer NOT NULL,
  outcome text NOT NULL,
  reason text,
  recorded_at timestamp(3) NOT NULL DEFAULT now(),
  PRIMARY KEY(operation_id,attempt),
  FOREIGN KEY(operation_id,account_id) REFERENCES bulk_operation(id,account_id) ON DELETE CASCADE ON UPDATE CASCADE
);

-- One fenced adapter for P3. A switch waits for in-flight transactions.
-- Raising max_slots requires an explicit verified pool budget.
CREATE TABLE bulk_executor (
  id integer PRIMARY KEY CHECK(id=1),
  generation integer NOT NULL DEFAULT 1,
  driver text NOT NULL DEFAULT 'pg-boss' CHECK (driver IN ('pg-boss','bullmq')),
  max_slots integer NOT NULL DEFAULT 2 CHECK (max_slots BETWEEN 0 AND 4),
  slots integer NOT NULL DEFAULT 2 CHECK (slots BETWEEN 0 AND 4),
  stable_since timestamp(3) NOT NULL DEFAULT now(),
  previous_rate double precision NOT NULL DEFAULT 0,
  sampled_at timestamp(3),
  pressure boolean NOT NULL DEFAULT false
);
INSERT INTO bulk_executor(id) VALUES (1);
CREATE FUNCTION fence_bulk_executor() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  NEW.generation:=OLD.generation+1;
  RETURN NEW;
END $$;
CREATE TRIGGER bulk_generation BEFORE UPDATE OF driver ON bulk_executor
FOR EACH ROW EXECUTE FUNCTION fence_bulk_executor();

DROP TRIGGER bulk_progress ON bulk_operation;
CREATE TRIGGER bulk_progress AFTER INSERT OR UPDATE OF prepared,processed,retry_at,finished_at
ON bulk_operation FOR EACH ROW EXECUTE FUNCTION notify_bulk_progress();
COMMIT;
