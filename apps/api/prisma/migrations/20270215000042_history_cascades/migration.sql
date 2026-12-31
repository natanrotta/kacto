CREATE OR REPLACE FUNCTION public.append_chat_history(
  account_key text, device_key text, chat_key text, kind message_content_type, change jsonb
) RETURNS void LANGUAGE plpgsql SET search_path TO public AS $$
DECLARE
  event_id text;
BEGIN
  -- A cascading account deletion can SET NULL the assignee while the
  -- corresponding AFTER trigger is still queued. Never recreate a child.
  IF NOT EXISTS (SELECT 1 FROM chat WHERE id = chat_key AND account_id = account_key
                 AND device_id = device_key AND deleted_at IS NULL) THEN
    RETURN;
  END IF;
  INSERT INTO message (account_id, device_id, chat_id, type, content_type, source, content, occurred_at)
  VALUES (account_key, device_key, chat_key, 'INTERNAL', kind, 'dashboard',
          jsonb_build_object('event', change)::text, clock_timestamp())
  RETURNING id INTO event_id;
  PERFORM live_event(account_key, 'message.updated', device_key, chat_key, event_id);
END $$;
