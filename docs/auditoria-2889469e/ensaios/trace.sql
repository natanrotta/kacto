-- Disposable database only. Run after queda.cjs and before testing a restore.
\set ON_ERROR_STOP on
DO $$ BEGIN
  IF current_database() <> 'audit_roles' OR EXISTS (SELECT 1 FROM account) THEN
    RAISE EXCEPTION 'Expected empty audit_roles';
  END IF;
END $$;
BEGIN;
INSERT INTO account(id,name,updated_at) VALUES ('audit-only','Backup LAB',now());
INSERT INTO agent(id,key,source,account_id,name) VALUES ('agent-lab','agent-lab','MCP','audit-only','LAB');
INSERT INTO account_event(id,account_id,occurred_at,source,type,correlation_id,published_at)
 VALUES ('event-lab','audit-only',now(),'system','chat.message_received','trace-lab',now());
INSERT INTO operation_decision(mode,detail,event_id,account_id,revision,reason,owner)
 VALUES ('active','{}','event-lab','audit-only',1,'single','agent-lab');
INSERT INTO agent_work(subject_type,id,account_id,agent_id,subject_id,status,event_count,due_at,updated_at)
 VALUES ('chat','work-lab','audit-only','agent-lab','chat-lab','done',1,now(),now());
INSERT INTO agent_work_event VALUES ('work-lab','event-lab');
INSERT INTO ai_action(id,account_id,status,title,mode,kind,code,agent_id,work_id,run_at)
 VALUES ('action-lab','audit-only','EXECUTED','Fake','DIRECT','send_message','AB23','agent-lab','work-lab',now());
INSERT INTO account_event(id,account_id,occurred_at,source,type,ai_action_id,correlation_id,published_at)
 VALUES ('result-lab','audit-only',now(),'system','chat.message_sent','action-lab','trace-lab',now());
COMMIT;
