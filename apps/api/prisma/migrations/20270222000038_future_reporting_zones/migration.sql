BEGIN;
SET LOCAL lock_timeout='5s';

-- Keep the original zone and the effective instants. A new zone only
-- takes effect when the preceding month ends in its own calendar.
CREATE TABLE crm_reporting_zone (
  account_id text NOT NULL REFERENCES crm_reporting(account_id) ON DELETE CASCADE,
  period date NOT NULL CHECK(extract(day from period)=1),
  starts_at timestamptz NOT NULL,
  zone text NOT NULL,
  PRIMARY KEY(account_id,period),
  UNIQUE(account_id,starts_at)
);

CREATE FUNCTION crm_zone_for(tenant text,base text,month_start date)
RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog,public AS $$
  SELECT coalesce((SELECT zone FROM public.crm_reporting_zone
    WHERE account_id=tenant AND period<=month_start ORDER BY period DESC LIMIT 1),base)
$$;

CREATE FUNCTION crm_period_at(tenant text,base text,instant timestamptz)
RETURNS date LANGUAGE sql STABLE STRICT SET search_path=pg_catalog,public AS $$
  SELECT coalesce((SELECT greatest(period,date_trunc('month',timezone(zone,instant))::date)
    FROM public.crm_reporting_zone WHERE account_id=tenant AND starts_at<=instant
    ORDER BY starts_at DESC LIMIT 1),date_trunc('month',timezone(base,instant))::date)
$$;

CREATE OR REPLACE FUNCTION crm_sales_change() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE policy crm_reporting; previous sales_recognition; effective date; origin date; amount_now bigint;
BEGIN
  IF TG_OP='UPDATE' AND (OLD.status,OLD.value_cents) IS NOT DISTINCT FROM (NEW.status,NEW.value_cents) THEN RETURN NULL; END IF;
  IF NEW.status<>'WON' AND (TG_OP='INSERT' OR OLD.status<>'WON') THEN RETURN NULL; END IF;
  SELECT * INTO policy FROM crm_reporting WHERE account_id=NEW.account_id FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  effective:=crm_period_at(NEW.account_id,policy.zone,clock_timestamp());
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
    origin:=crm_period_at(NEW.account_id,policy.zone,timezone('UTC',NEW.closed_at));
    IF origin IS NULL OR origin<policy.first_month THEN RETURN NULL; END IF;
    origin:=least(origin,effective);
    INSERT INTO sales_recognition(account_id,deal_id,origin_month,pipeline_id,team_member,amount)
     VALUES(NEW.account_id,NEW.id,origin,NEW.pipeline_id,coalesce(NEW.assignee_user_id,NEW.assignee_agent_id),amount_now);
    INSERT INTO sales_delta(account_id,period,origin_month,pipeline_id,team_member,quantity,cents,reason)
     VALUES(NEW.account_id,effective,origin,NEW.pipeline_id,coalesce(NEW.assignee_user_id,NEW.assignee_agent_id),1,amount_now,'won');
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION crm_close_sales(tenant text) RETURNS boolean LANGUAGE plpgsql SET search_path=public AS $$
DECLARE policy crm_reporting; until_utc timestamp; next_period date;
BEGIN
 SELECT * INTO policy FROM crm_reporting WHERE account_id=tenant FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN false; END IF;
 policy.zone:=crm_zone_for(tenant,policy.zone,policy.next_month);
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
