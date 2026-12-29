CREATE INDEX CONCURRENTLY "message_device_reply_created_id_idx"
ON "message" ("device_id", "reply_to_message_id", "created_at", "id")
WHERE "type" = 'OUTBOUND' AND "reply_to_message_id" IS NOT NULL AND "idempotency_key" IS NOT NULL;
