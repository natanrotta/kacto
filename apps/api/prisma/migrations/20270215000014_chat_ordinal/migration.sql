-- One statement. Run outside transaction blocks on populated clusters.
CREATE INDEX CONCURRENTLY "account_event_account_id_chat_id_type_ordinal_idx"
ON "account_event" ("account_id","chat_id","type","ordinal");
