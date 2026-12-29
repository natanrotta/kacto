-- A move affects both ends. Aggregate transition tables once per statement,
-- including bulk moves and renumbering. Inserts/deletes retain their original
-- notice (the total deal count changes). Older listeners ignore the extra field.
CREATE FUNCTION public.deal_updated_live() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
BEGIN
  PERFORM pg_notify('live_events', json_build_object(
    'a', c.account_id, 't', 'deal.updated', 'p', c.pipeline_id,
    'stages', array_agg(c.stage_id ORDER BY c.stage_id)
  )::text)
  FROM (
    SELECT account_id, pipeline_id, stage_id FROM previous
    UNION
    SELECT account_id, pipeline_id, stage_id FROM changed
  ) c
  GROUP BY c.account_id, c.pipeline_id;
  RETURN NULL;
END $$;

CREATE OR REPLACE TRIGGER deal_live_updated AFTER UPDATE ON public.deal
  REFERENCING OLD TABLE AS previous NEW TABLE AS changed
  FOR EACH STATEMENT EXECUTE FUNCTION public.deal_updated_live();
