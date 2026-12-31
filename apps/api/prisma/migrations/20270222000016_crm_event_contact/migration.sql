CREATE INDEX CONCURRENTLY crm_event_contact_expiry ON crm_event(account_id,contact_id,id) WHERE contact_id IS NOT NULL;
