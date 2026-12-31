BEGIN;
SET LOCAL lock_timeout='5s';
-- Setup is explicit. Neither legacy totals nor partial calendar months close.
CREATE TABLE crm_reporting (
  account_id text PRIMARY KEY REFERENCES account(id) ON DELETE CASCADE,
  zone text NOT NULL,
  first_month date NOT NULL,
  next_month date NOT NULL CHECK(next_month>=first_month),
  activated_at timestamp(3) NOT NULL DEFAULT timezone('UTC',clock_timestamp()),
  CHECK (extract(day from first_month)=1 AND extract(day from next_month)=1)
);
CREATE TABLE sales_recognition (
  account_id text NOT NULL,
  deal_id text PRIMARY KEY,
  origin_month date NOT NULL,
  pipeline_id text NOT NULL,
  team_member text,
  amount bigint NOT NULL,
  FOREIGN KEY (deal_id,account_id) REFERENCES deal(id,account_id) ON DELETE CASCADE
);
-- Deltas contain no contact, conversation or deal identifiers.
CREATE TABLE sales_delta (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id text NOT NULL REFERENCES crm_reporting(account_id) ON DELETE CASCADE,
  period date NOT NULL, origin_month date NOT NULL, pipeline_id text,
  team_member text, quantity integer NOT NULL, cents bigint NOT NULL,
  reason text NOT NULL, actor_id text, intent uuid, recorded_at timestamp(3) NOT NULL DEFAULT timezone('UTC',clock_timestamp()),
  UNIQUE(account_id,intent)
);
CREATE INDEX sales_delta_month ON sales_delta(account_id,period);
CREATE TABLE sales_close (
  account_id text NOT NULL REFERENCES crm_reporting(account_id) ON DELETE CASCADE,
  period date NOT NULL, zone text NOT NULL, rule integer NOT NULL,
  quantity bigint NOT NULL, cents numeric NOT NULL, adjustments bigint NOT NULL, adjustment_cents numeric NOT NULL,
  closed_at timestamp(3) NOT NULL DEFAULT timezone('UTC',clock_timestamp()),
  PRIMARY KEY (account_id,period)
);
CREATE FUNCTION crm_sales_change() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE policy crm_reporting; previous sales_recognition; effective date; origin date; amount_now bigint;
BEGIN
  IF TG_OP='UPDATE' AND (OLD.status,OLD.value_cents) IS NOT DISTINCT FROM (NEW.status,NEW.value_cents) THEN RETURN NULL; END IF;
  IF NEW.status<>'WON' AND (TG_OP='INSERT' OR OLD.status<>'WON') THEN RETURN NULL; END IF;
  SELECT * INTO policy FROM crm_reporting WHERE account_id=NEW.account_id FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  effective:=date_trunc('month',clock_timestamp() AT TIME ZONE policy.zone)::date;
  IF effective<policy.first_month THEN RETURN NULL; END IF;
  effective:=greatest(effective,policy.next_month);
  amount_now:=coalesce(NEW.value_cents,0);
  SELECT * INTO previous FROM sales_recognition WHERE account_id=NEW.account_id AND deal_id=NEW.id FOR UPDATE;
  IF FOUND THEN
    IF NEW.status<>'WON' OR amount_now<>previous.amount THEN
      INSERT INTO sales_delta(account_id,period,origin_month,pipeline_id,team_member,quantity,cents,reason)
      VALUES(NEW.account_id,effective,previous.origin_month,previous.pipeline_id,previous.team_member,
        CASE WHEN NEW.status='WON' THEN 0 ELSE -1 END,
        CASE WHEN NEW.status='WON' THEN amount_now ELSE 0 END - previous.amount,
        CASE WHEN NEW.status='WON' THEN 'value' ELSE 'reopened' END);
    END IF;
    IF NEW.status='WON' THEN
      UPDATE sales_recognition SET amount=amount_now WHERE deal_id=NEW.id AND account_id=NEW.account_id;
    ELSE
      DELETE FROM sales_recognition WHERE deal_id=NEW.id AND account_id=NEW.account_id;
    END IF;
  ELSIF NEW.status='WON' AND (TG_OP='INSERT' OR OLD.status<>'WON') THEN
    origin:=date_trunc('month',timezone(policy.zone,timezone('UTC',NEW.closed_at)))::date;
    IF origin IS NULL OR origin<policy.first_month THEN RETURN NULL; END IF;
    origin:=least(origin,effective);
    INSERT INTO sales_recognition(account_id,deal_id,origin_month,pipeline_id,team_member,amount)
     VALUES(NEW.account_id,NEW.id,origin,NEW.pipeline_id,coalesce(NEW.assignee_user_id,NEW.assignee_agent_id),amount_now);
    INSERT INTO sales_delta(account_id,period,origin_month,pipeline_id,team_member,quantity,cents,reason)
     VALUES(NEW.account_id,effective,origin,NEW.pipeline_id,coalesce(NEW.assignee_user_id,NEW.assignee_agent_id),1,amount_now,'won');
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER crm_sales_change AFTER INSERT OR UPDATE OF status,value_cents ON deal
 FOR EACH ROW EXECUTE FUNCTION crm_sales_change();
CREATE FUNCTION crm_close_sales(tenant text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE policy crm_reporting; until_utc timestamp; next_period date;
BEGIN
 SELECT * INTO policy FROM crm_reporting WHERE account_id=tenant FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN false; END IF;
 next_period:=(policy.next_month+interval '1 month')::date;
 until_utc:=timezone('UTC',timezone(policy.zone,next_period::timestamp));
 IF until_utc>timezone('UTC',clock_timestamp()) THEN RETURN false; END IF;
 IF EXISTS(SELECT FROM account_event WHERE account_id=tenant AND occurred_at>=policy.activated_at
    AND occurred_at<until_utc AND (seq IS NULL OR disposition='quarantined')) THEN RETURN false; END IF;
 INSERT INTO sales_close(account_id,period,zone,rule,quantity,cents,adjustments,adjustment_cents)
 SELECT tenant,policy.next_month,policy.zone,1,
   coalesce(sum(quantity) FILTER(WHERE origin_month=period AND actor_id IS NULL),0),
   coalesce(sum(cents) FILTER(WHERE origin_month=period AND actor_id IS NULL),0),
   coalesce(sum(quantity) FILTER(WHERE origin_month<>period OR actor_id IS NOT NULL),0),
   coalesce(sum(cents) FILTER(WHERE origin_month<>period OR actor_id IS NOT NULL),0)
 FROM sales_delta WHERE account_id=tenant AND period=policy.next_month;
 UPDATE crm_reporting SET next_month=next_period WHERE account_id=tenant;
 RETURN true;
END $$;
COMMIT;
