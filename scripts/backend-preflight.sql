-- psql -X -v account_id=... -f scripts/backend-preflight.sql
-- Run for one rollout account. Only aggregate counts leave the database.
-- No output row means that the requested account was not found.
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL lock_timeout = '1s';
SELECT
  (SELECT count(*) FROM agent
   WHERE account_id = a.id AND deleted_at IS NULL) AS agents,
  (SELECT count(*) FROM custom_field_template
   WHERE account_id = a.id AND deleted_at IS NULL AND archived_at IS NULL) AS active_templates,
  (SELECT count(*) FROM (
     SELECT deal_id FROM deal_tag WHERE account_id = a.id
     GROUP BY deal_id HAVING count(*) > 50
   ) AS over_limit) AS deals_over_tag_limit
FROM account a WHERE a.id = :'account_id';
COMMIT;
