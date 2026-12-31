BEGIN;
SET LOCAL lock_timeout='5s';
-- A contact with several channels does not opt any of them into deal history.
CREATE TABLE deal_timeline (
 account_id text NOT NULL,
 deal_id text NOT NULL PRIMARY KEY,
 chat_id text NOT NULL,device_id text NOT NULL,
 linked_by text NOT NULL,
 linked_at timestamp(3) NOT NULL DEFAULT now(),
 FOREIGN KEY(deal_id,account_id) REFERENCES deal(id,account_id) ON DELETE CASCADE,
 FOREIGN KEY(chat_id,device_id,account_id) REFERENCES chat(id,device_id,account_id) ON DELETE CASCADE
);
CREATE INDEX timeline_chat ON deal_timeline(chat_id);
CREATE OR REPLACE FUNCTION public.append_chat_history(
 account_key text,device_key text,chat_key text,kind message_content_type,change jsonb
) RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 INSERT INTO chat_history_pending(account_id,device_id,chat_id,kind,change)
 SELECT account_key,device_key,chat_key,kind,change FROM chat c
 WHERE c.account_id=account_key AND c.id=chat_key AND c.device_id=device_key AND c.deleted_at IS NULL;
END $$;

CREATE OR REPLACE FUNCTION public.chat_deal_history() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE linked record; change jsonb; next_name text;
BEGIN
 SELECT c.id,c.device_id INTO linked FROM deal_timeline l
 JOIN chat c ON c.id=l.chat_id AND c.account_id=l.account_id
 JOIN device d ON c.device_id=d.id AND d.account_id=c.account_id
 WHERE l.account_id=NEW.account_id AND l.deal_id=NEW.id AND c.contact_id=NEW.contact_id
   AND NOT d.is_notifier AND d.deleted_at IS NULL AND c.deleted_at IS NULL AND NOT c.is_group
 FOR SHARE OF l,c;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT name INTO next_name FROM pipeline WHERE id=NEW.pipeline_id AND account_id=NEW.account_id;
 -- A close or reopen also changes the stage. Keep one private indication.
 IF OLD.status IS DISTINCT FROM NEW.status THEN
   change:=jsonb_build_object('kind','status','dealId',NEW.id,'pipeline',next_name,'from',OLD.status,'to',NEW.status);
 ELSE
   change:=jsonb_build_object('kind','stage','dealId',NEW.id,
    'fromPipeline',(SELECT name FROM pipeline WHERE id=OLD.pipeline_id AND account_id=NEW.account_id),
    'toPipeline',next_name,
    'from',(SELECT name FROM pipeline_stage WHERE id=OLD.stage_id AND account_id=NEW.account_id),
    'to',(SELECT name FROM pipeline_stage WHERE id=NEW.stage_id AND account_id=NEW.account_id));
 END IF;
 PERFORM append_chat_history(NEW.account_id,linked.device_id,linked.id,'deal_event',change);
 RETURN NULL;
END $$;
COMMIT;
