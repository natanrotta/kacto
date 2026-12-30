BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE custom_field_template ADD COLUMN rollout_snapshot jsonb;
-- Require a fresh approval for pending legacy jobs. No unapproved defaults.
UPDATE custom_field_template SET rollout_failed=true WHERE rollout_version IS NOT NULL;
COMMIT;
