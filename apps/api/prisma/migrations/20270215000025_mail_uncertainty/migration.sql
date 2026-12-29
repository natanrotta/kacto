-- An unacknowledged submission must survive retries and lease recovery.
ALTER TABLE mail_outbox ADD COLUMN previously_uncertain boolean NOT NULL DEFAULT false;
UPDATE mail_outbox SET previously_uncertain = true
WHERE attempts > 0 AND state IN ('pending','sending');
