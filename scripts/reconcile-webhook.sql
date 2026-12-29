-- psql -v account_id=... -v delivery_id=... -f scripts/reconcile-webhook.sql
-- Metadata only. Does not send, acknowledge, change the budget or hold a lease.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
WITH selected AS (
  SELECT d.id, d.cycle, d.status, d.next_attempt_at
  FROM webhook_delivery d
  WHERE d.id = :'delivery_id' AND (
    EXISTS (SELECT 1 FROM device v WHERE v.id = d.device_id AND v.account_id = :'account_id')
    OR EXISTS (SELECT 1 FROM account_webhook w WHERE w.id = d.account_webhook_id AND w.account_id = :'account_id')
  )
), cycles AS (
  SELECT cycle FROM selected
  UNION
  (SELECT r.cycle FROM webhook_delivery_replay r JOIN selected s ON s.id = r.delivery_id
    WHERE r.account_id = :'account_id' ORDER BY r.cycle DESC LIMIT 20)
), attempts AS (
  SELECT a.cycle, count(*) FILTER (WHERE a.reserved) AS reserved,
    count(*) FILTER (WHERE a.outcome = 'interrupted' OR a.error = 'outcome_unknown') AS uncertain,
    max(a.finished_at) AS last_finished
  FROM delivery_attempt a JOIN selected s ON s.id = a.delivery_id
  WHERE a.account_id = :'account_id' AND a.started_at > now() - interval '30 days'
  GROUP BY a.cycle
)
SELECT c.cycle, r.requested_at, r.user_id IS NOT NULL AS actor_recorded,
       CASE WHEN c.cycle = s.cycle THEN s.status::text END AS current_status,
       coalesce(a.reserved,0) AS reservations, coalesce(a.uncertain,0) AS uncertain,
       a.last_finished,
       CASE WHEN c.cycle = s.cycle AND s.status = 'PENDING'
            THEN s.next_attempt_at END AS next_attempt
FROM selected s CROSS JOIN cycles c
LEFT JOIN webhook_delivery_replay r
  ON r.delivery_id = s.id AND r.cycle = c.cycle AND r.account_id = :'account_id'
LEFT JOIN attempts a ON a.cycle = c.cycle
ORDER BY c.cycle DESC LIMIT 20;
COMMIT;
