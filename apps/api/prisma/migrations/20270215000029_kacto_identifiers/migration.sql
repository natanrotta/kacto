-- Keep notifications and audit attribution working during a rolling upgrade.
-- A connector or API from the previous release may still set the old GUC.
BEGIN;

ALTER FUNCTION public.pingo_bump_routing_version() RENAME TO kacto_bump_routing_version;

CREATE OR REPLACE TRIGGER group_account_event
  AFTER UPDATE OF name, avatar_checked_at ON public.chat
  FOR EACH ROW WHEN (
    NEW.is_group AND NEW.deleted_at IS NULL
    AND current_setting('kacto.history_import', true) IS DISTINCT FROM 'on'
    AND current_setting('pingo.history_import', true) IS DISTINCT FROM 'on'
    AND (OLD.name <> NEW.name OR
         (OLD.avatar_checked_at IS NOT NULL AND NEW.avatar_checked_at IS NULL))
  )
  EXECUTE FUNCTION public.group_account_event();

CREATE OR REPLACE FUNCTION public.message_live()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.content_type = 'revoke' THEN
    RETURN NULL;
  END IF;
  IF current_setting('kacto.history_import', true) = 'on'
    OR current_setting('pingo.history_import', true) = 'on' THEN
    RETURN NULL;
  END IF;
  IF NEW.content_type = 'reaction' THEN
    IF TG_OP = 'INSERT'
      OR OLD.status IS DISTINCT FROM NEW.status
      OR OLD.content IS DISTINCT FROM NEW.content THEN
      PERFORM live_event(
        NEW.account_id, 'message.reaction', NEW.device_id, NEW.chat_id,
        COALESCE(NEW.reply_to_message_id, (
          SELECT t.id FROM message t
          WHERE t.chat_id = NEW.chat_id
            AND t.wa_message_id = NEW.target_wa_message_id)));
    END IF;
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_notify('live_events', json_strip_nulls(json_build_object(
      'a', NEW.account_id, 't', 'message.created', 'd', NEW.device_id,
      'c', NEW.chat_id, 'm', NEW.id,
      'r', CASE NEW.type WHEN 'INBOUND' THEN 'in' ELSE 'out' END
    ))::text);
    RETURN NULL;
  END IF;
  IF OLD.media_status IS DISTINCT FROM NEW.media_status THEN
    PERFORM live_event(
      NEW.account_id, 'media.updated', NEW.device_id, NEW.chat_id, NEW.id);
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status
    OR OLD.content IS DISTINCT FROM NEW.content
    OR OLD.content_type IS DISTINCT FROM NEW.content_type
    OR OLD.edited_at IS DISTINCT FROM NEW.edited_at
    OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at THEN
    PERFORM live_event(
      NEW.account_id, 'message.updated', NEW.device_id, NEW.chat_id, NEW.id);
  END IF;
  RETURN NULL;
END $function$;

CREATE OR REPLACE FUNCTION public.record_destination_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
 tenant text;
 target text;
 kind text;
 line text;
 reason text := 'configured';
BEGIN
 IF TG_TABLE_NAME='device_webhook' THEN
   kind:='device'; target:=NEW.device_id; line:=NEW.hook;
   SELECT account_id INTO tenant FROM device WHERE id=target;
   IF TG_OP='UPDATE' THEN
     IF OLD.url IS NOT DISTINCT FROM NEW.url AND OLD.secret_encrypted IS NOT DISTINCT FROM NEW.secret_encrypted THEN RETURN NEW; END IF;
     UPDATE webhook_delivery SET next_attempt_at=clock_timestamp() AT TIME ZONE 'UTC',
        claim_id=NULL,last_status_code=NULL,last_error=NULL
        WHERE device_id=target AND hook=line AND status='PENDING';
   END IF;
   IF NEW.url IS NULL THEN reason:='revoked'; END IF;
 ELSIF TG_TABLE_NAME='agent' THEN
   kind:='agent'; target:=NEW.id; tenant:=NEW.account_id;
   IF OLD.response_webhook_url IS NOT DISTINCT FROM NEW.response_webhook_url AND OLD.response_webhook_secret IS NOT DISTINCT FROM NEW.response_webhook_secret
      AND OLD.active=NEW.active AND OLD.deleted_at IS NOT DISTINCT FROM NEW.deleted_at
      AND OLD.queue_paused_at IS NOT DISTINCT FROM NEW.queue_paused_at THEN RETURN NEW; END IF;
   IF NEW.response_webhook_url IS NULL OR NOT NEW.active OR NEW.deleted_at IS NOT NULL THEN reason:='revoked';
   ELSIF NEW.queue_paused_at IS NOT NULL THEN reason:='paused'; END IF;
 ELSE
   kind:='account'; target:=OLD.id; tenant:=OLD.account_id;
   IF TG_OP='DELETE' THEN reason:='revoked';
   ELSIF OLD.url=NEW.url AND OLD.sealed_secret=NEW.sealed_secret AND OLD.event_types=NEW.event_types AND OLD.pipeline_ids=NEW.pipeline_ids AND OLD.paused_at IS NOT DISTINCT FROM NEW.paused_at THEN RETURN NEW;
   ELSIF NEW.paused_at IS NOT NULL THEN reason:='paused'; END IF;
 END IF;
 IF EXISTS(SELECT FROM account WHERE id=tenant) THEN
   INSERT INTO destination_revision(account_id,destination,destination_id,hook,operator_id,reason)
   VALUES(tenant,kind,target,line,COALESCE(
     NULLIF(current_setting('kacto.operator', true), ''),
     NULLIF(current_setting('pingo.operator', true), '')
   ),reason);
 END IF;
 RETURN NULL;
END;
$function$;

COMMIT;
