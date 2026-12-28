\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE amostra (LIKE public.account_event INCLUDING ALL);
INSERT INTO amostra (id,account_id,type,chat_id,occurred_at,source,ordinal,seq,published_at,payload)
SELECT gen_random_uuid()::text,md5('conta'),CASE WHEN i%4=0 THEN 'deal.updated' ELSE 'chat.message_received' END,
CASE WHEN i%4<>0 THEN md5((i%5000)::text) END, now() - i*interval '1s','system',i,i,now(),jsonb_build_object('texto',repeat('a',120))
FROM generate_series(1,100000) i;
ANALYZE amostra;
SET LOCAL plan_cache_mode=force_generic_plan;
PREPARE conferir(text,text,text,bigint) AS
SELECT id FROM amostra WHERE account_id=$1 AND chat_id=$2 AND type=$3 AND ordinal>$4 LIMIT 1;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE conferir(md5('conta'),md5('3'),'chat.message_received',95003);
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE conferir(md5('conta'),md5('3'),'chat.message_received',95003);
CREATE INDEX amostra_chat ON amostra(account_id, chat_id, type, ordinal);
ANALYZE amostra;
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE conferir(md5('conta'),md5('3'),'chat.message_received',95003);
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF) EXECUTE conferir(md5('conta'),md5('3'),'chat.message_received',95003);
SELECT pg_size_pretty(pg_relation_size('amostra_chat'));
DEALLOCATE conferir;
ROLLBACK;
