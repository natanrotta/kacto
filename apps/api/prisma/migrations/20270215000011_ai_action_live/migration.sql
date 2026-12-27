-- Same channel as chat. NOTIFY is delivered only when the transaction commits.
-- Keep these three statuses in sync with AI_ACTION_PENDING_STATUSES.
CREATE FUNCTION notify_ai_action_live() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  waiting ai_action_status[] := ARRAY['PENDING','HANDOFF_OPEN','UNCONFIRMED']::ai_action_status[];
  was_pending boolean := TG_OP <> 'INSERT' AND OLD.status = ANY(waiting);
  is_pending boolean := TG_OP <> 'DELETE' AND NEW.status = ANY(waiting);
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = NEW.status THEN RETURN NULL; END IF;
  PERFORM pg_notify('live_events', json_build_object(
    'a', COALESCE(NEW.account_id, OLD.account_id),
    't', 'ai_action.updated',
    'actionId', COALESCE(NEW.id, OLD.id),
    'pendingChange', CASE WHEN is_pending AND NOT was_pending THEN 'entered'
                          WHEN was_pending AND NOT is_pending THEN 'left'
                          ELSE 'none' END
  )::text);
  RETURN NULL;
END $$;

CREATE TRIGGER ai_action_live
AFTER INSERT OR UPDATE OF status OR DELETE ON ai_action
FOR EACH ROW EXECUTE FUNCTION notify_ai_action_live();
