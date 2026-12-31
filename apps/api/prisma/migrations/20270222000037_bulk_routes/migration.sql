BEGIN;
SET LOCAL lock_timeout='5s';

-- Explicit pilot assignments are opt-in. Negative generations never match
-- a signal from the global executor, including on the first switch.
CREATE SEQUENCE crm_bulk_generation AS integer INCREMENT BY -1 START WITH -1 MAXVALUE -1 NO CYCLE;
CREATE TABLE crm_bulk_route (
  account_id text PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE,
  driver text NOT NULL CHECK (driver IN ('pg-boss','bullmq')),
  paused boolean NOT NULL DEFAULT false,
  generation integer NOT NULL CHECK(generation < 0)
);
CREATE FUNCTION crm_rotate_bulk_route() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    IF EXISTS(SELECT 1 FROM public.account WHERE id=OLD.account_id) THEN
      RAISE EXCEPTION 'Switch back with UPDATE to preserve the generation';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP='UPDATE' AND NEW.account_id IS DISTINCT FROM OLD.account_id THEN
    RAISE EXCEPTION 'Bulk route cannot change accounts';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('bulk:'||NEW.account_id,0));
  NEW.generation:=nextval('public.crm_bulk_generation');
  RETURN NEW;
END $$;
CREATE TRIGGER crm_bulk_fence BEFORE INSERT OR UPDATE OR DELETE ON crm_bulk_route
  FOR EACH ROW EXECUTE FUNCTION crm_rotate_bulk_route();

-- One round trip for the tenant fence, current budget and a bounded
-- attempt at each lane. A busy lane must never deserialize the payload.
CREATE FUNCTION crm_bulk_admit(tenant text, requested text, epoch integer, budget integer)
RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,public AS $$
DECLARE
  limits public.bulk_executor%ROWTYPE;
  route public.crm_bulk_route%ROWTYPE;
  lane integer;
BEGIN
  IF NOT pg_try_advisory_xact_lock(hashtextextended('bulk:'||tenant,0)) THEN RETURN false; END IF;
  SELECT * INTO limits FROM public.bulk_executor WHERE id=1 FOR KEY SHARE;
  IF NOT FOUND OR limits.pressure THEN RETURN false; END IF;
  IF requested IS NOT NULL THEN
    SELECT * INTO route FROM public.crm_bulk_route WHERE account_id=tenant;
    IF route.paused OR requested<>coalesce(route.driver,limits.driver)
       OR (epoch IS NOT NULL AND epoch<>coalesce(route.generation,limits.generation))
       OR (epoch IS NULL AND route.generation IS NOT NULL)
    THEN RETURN false; END IF;
  END IF;
  FOR lane IN 1..least(budget,limits.max_slots,limits.slots) LOOP
    IF pg_try_advisory_xact_lock(31567,lane) THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END $$;
COMMIT;
