CREATE INDEX deal_contact_id_created_at_id_idx ON deal (contact_id, created_at, id);
CREATE INDEX scheduled_message_cancelable_idx ON scheduled_message (chat_id, account_id)
  WHERE status = 'SCHEDULED' AND cancel_on_reply AND claimed_at IS NULL;
