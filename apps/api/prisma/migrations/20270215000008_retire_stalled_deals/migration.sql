-- Stop the persisted schedule on existing installations. On a fresh database
-- pg-boss creates its own schema when the first worker starts.
DO $$
BEGIN
  IF to_regclass('pgboss.schedule') IS NOT NULL THEN
    DELETE FROM pgboss.schedule WHERE name = 'stalled-deals';
  END IF;
END $$;

-- Keep the activity log and previous deliveries intact.
UPDATE account_webhook SET event_types = array_remove(event_types, 'deal.stalled')
WHERE 'deal.stalled' = ANY(event_types);

UPDATE agent SET hears = hears - 'deal.stalled' WHERE hears ? 'deal.stalled';
