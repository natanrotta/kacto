\set ON_ERROR_STOP on
CREATE TEMP TABLE tags_audit (LIKE public.tag INCLUDING ALL);
DROP INDEX pg_temp.tags_audit_account_id_label_id_idx;
INSERT INTO tags_audit (id,account_id,label,color)
 SELECT md5(i::text),CASE WHEN i%4=0 THEN 'B' ELSE 'A' END,
 'etiqueta-'||lpad(i::text,6,'0'),'blue' FROM generate_series(1,40000) i;
VACUUM ANALYZE tags_audit;
CREATE TEMP TABLE deals_audit (LIKE public.deal INCLUDING ALL);
INSERT INTO deals_audit (id,account_id,pipeline_id,stage_id,contact_id,position,stage_entered_at)
 SELECT md5(i::text),'A','funil','etapa',md5((i+1)::text),lpad(i::text,6,'0'), '2026-01-01'::timestamp + (i/500)*interval '1 minute' FROM generate_series(1,80000) i;
VACUUM ANALYZE deals_audit;
CREATE FUNCTION pg_temp.runplan(label text, q text) RETURNS table(case_name text, root text, time_ms numeric, buffers int, plan text) LANGUAGE plpgsql AS $$
DECLARE p jsonb;
BEGIN
 FOR n IN 1..6 LOOP
  EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) '||q INTO p;
  IF n>1 THEN
   case_name:=label;
   root:=p->0->'Plan'->'Plans'->0->>'Node Type';
   time_ms:=(p->0->>'Execution Time')::numeric;
   buffers:=(p->0->'Plan'->>'Local Hit Blocks')::int+(p->0->'Plan'->>'Local Read Blocks')::int;
   plan:=p::text;
   RETURN NEXT;
  END IF;
 END LOOP;
END $$;
CREATE TEMP TABLE checks (name text, q text);
INSERT INTO checks VALUES
('tag-first', $q$SELECT id,label,color FROM tags_audit WHERE account_id='A' ORDER BY label,id LIMIT 21$q$),
('tag-deep-or', $q$SELECT id,label,color FROM tags_audit WHERE account_id='A' AND (label>'etiqueta-030001' OR (label='etiqueta-030001' AND id>md5('30001'))) ORDER BY label,id LIMIT 21$q$),
('tag-deep-tuple', $q$SELECT id,label,color FROM tags_audit WHERE account_id='A' AND (label,id)>('etiqueta-030001',md5('30001')) ORDER BY label,id LIMIT 21$q$),
('deal-deep', $q$SELECT id,position,stage_entered_at FROM deals_audit WHERE account_id='A' AND pipeline_id='funil' AND stage_id='etapa' AND (stage_entered_at,id) > ('2026-01-01 02:00:00',md5('60001')) ORDER BY stage_entered_at,id LIMIT 21$q$);
CREATE TEMP TABLE stat AS SELECT 'atual' AS version,r.* FROM checks c CROSS JOIN LATERAL pg_temp.runplan(name,q) r;
CREATE INDEX ix_tags_audit ON tags_audit(account_id,label,id);
CREATE INDEX ix_deals_audit ON deals_audit(stage_id,stage_entered_at,id);
INSERT INTO stat SELECT 'candidato',r.* FROM checks c CROSS JOIN LATERAL pg_temp.runplan(name,q) r;
SELECT case_name,version,root,percentile_disc(0.5) WITHIN GROUP (ORDER BY time_ms) AS median_ms,percentile_disc(0.5) WITHIN GROUP (ORDER BY buffers) AS median_blocks FROM stat GROUP BY case_name,version,root ORDER BY case_name,version;
SELECT pg_size_pretty(pg_relation_size('ix_tags_audit')),pg_size_pretty(pg_relation_size('ix_deals_audit'));

-- Compare the same insert batches with and without the paging index.
-- Temporary tables isolate the test and exclude WAL, network and commit cost.
CREATE TEMP TABLE tags_control (LIKE public.tag INCLUDING ALL);
DROP INDEX pg_temp.tags_control_account_id_label_id_idx;
INSERT INTO tags_control SELECT * FROM tags_audit;
VACUUM ANALYZE tags_control;
CREATE TEMP TABLE write_samples (version text, time_ms numeric);
DO $$
DECLARE
  p jsonb;
  destination text;
  iteration int;
BEGIN
  FOR iteration IN 1..42 LOOP
    -- Alternate order so the same index is not always tested first.
    FOREACH destination IN ARRAY (CASE WHEN iteration%2=0
        THEN ARRAY['tags_control','tags_audit'] ELSE ARRAY['tags_audit','tags_control'] END) LOOP
      EXECUTE format($query$
        EXPLAIN (ANALYZE, FORMAT JSON)
        INSERT INTO pg_temp.%I (id, account_id, label, color)
        SELECT md5(i::text), 'A', 'etiqueta-'||lpad(i::text,6,'0'), 'blue'
        FROM generate_series($1, $1 + 199) i
      $query$,destination) INTO p USING 40001 + (iteration-1)*200;
      IF iteration>2 THEN
        INSERT INTO write_samples VALUES (destination, (p->0->>'Execution Time')::numeric);
      END IF;
    END LOOP;
  END LOOP;
END $$;
SELECT version, count(*) AS samples,
       percentile_disc(0.5) WITHIN GROUP (ORDER BY time_ms) AS median_ms,
       percentile_disc(0.95) WITHIN GROUP (ORDER BY time_ms) AS p95_ms
FROM write_samples GROUP BY version ORDER BY version;
