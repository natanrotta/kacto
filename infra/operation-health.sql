-- psql -X -v account_id=... [-v event_id=...] -f infra/operation-health.sql
-- No message bodies, tool inputs, contact identities or error details.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout = '10s';
SET LOCAL TIME ZONE 'UTC';
SELECT state, count(*) AS entries, sum(greatest(attempts-1,0)) AS retries,
  count(*) FILTER (WHERE finished_at IS NULL AND due_at < now()) AS overdue,
  max(now()-due_at) FILTER (WHERE finished_at IS NULL AND due_at < now()) AS oldest_overdue
FROM event_inbox WHERE account_id=:'account_id' GROUP BY state;
SELECT count(*) FILTER (WHERE disposition='quarantined') AS quarantined,
  count(*) FILTER (WHERE published_at IS NULL AND disposition IS NULL) AS unpublished,
  max(now()-created_at) FILTER (WHERE published_at IS NULL AND disposition IS NULL) AS oldest_unpublished
FROM account_event WHERE account_id=:'account_id';
SELECT mode, reason, count(*) AS decisions_24h,
  percentile_disc(0.95) WITHIN GROUP (ORDER BY d.created_at-e.created_at) AS created_to_decision_p95
FROM operation_decision d JOIN account_event e ON d.account_id=e.account_id AND e.id=d.event_id
WHERE d.account_id=:'account_id' AND d.created_at >= now()-interval '1 day'
GROUP BY mode,reason;
SELECT status, count(*) AS works, sum(greatest(attempts-1,0)) AS retries,
  max(now()-due_at) FILTER (WHERE status IN ('queued','gathering') AND due_at<now()) AS overdue,
  max(now()-expires_at) FILTER (WHERE status IN ('sending','delivered') AND expires_at<now()) AS expired
FROM agent_work WHERE account_id=:'account_id' GROUP BY status;
SELECT mode, status, count(*) AS actions, max(now()-run_at) AS oldest_run
FROM ai_action WHERE account_id=:'account_id' AND status IN ('EXECUTING','UNCONFIRMED')
GROUP BY mode,status;
\if :{?event_id}
SELECT e.correlation_id,e.id AS event_id,e.type,e.created_at,e.published_at,e.disposition,
  d.mode,d.revision,d.reason,d.owner,d.created_at AS decided_at,
  w.id AS work_id,w.agent_id,w.status AS work_status,w.due_at,w.attempts,w.delivered_at,w.confirmed_at,
  a.id AS action_id,a.status AS action_status,a.run_at,outcome.id AS result_event,outcome.type AS result_type
FROM account_event e
LEFT JOIN operation_decision d ON d.account_id=e.account_id AND d.event_id=e.id
LEFT JOIN agent_work_event link ON link.event_id=e.id
LEFT JOIN agent_work w ON w.id=link.work_id AND w.account_id=e.account_id
LEFT JOIN ai_action a ON a.work_id=w.id AND a.account_id=e.account_id
LEFT JOIN account_event outcome ON outcome.ai_action_id=a.id AND outcome.account_id=e.account_id
WHERE e.account_id=:'account_id' AND e.id=:'event_id'
ORDER BY w.created_at,a.created_at,outcome.ordinal;
\endif
COMMIT;
