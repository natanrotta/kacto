-- Bound the queue pressure sample to due QR sends, independent of chat size.
CREATE INDEX CONCURRENTLY message_ready_queue_idx ON message(send_after,device_id)
WHERE type='OUTBOUND' AND status='PENDING' AND send_after IS NOT NULL;
