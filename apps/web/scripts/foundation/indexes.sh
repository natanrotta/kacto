#!/bin/bash
# Exercise the projected columns and indexes of the two option queries on a private database.
set -euo pipefail
pg=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust pgvector/pgvector:pg15)
trap 'docker rm -fv "$pg" >/dev/null' EXIT
for i in {1..90}; do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$pg" psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
BEGIN;
CREATE TEMP TABLE email_campaign (
 id text PRIMARY KEY, account_id text NOT NULL, created_at timestamp(3) NOT NULL,
 name text NOT NULL, started_at timestamp(3), status text NOT NULL, UNIQUE(id,account_id));
CREATE INDEX campaign_account_created ON email_campaign (account_id,created_at DESC);
CREATE TEMP TABLE tag (id text PRIMARY KEY, account_id text NOT NULL, UNIQUE(id,account_id));
CREATE INDEX tag_account ON tag(account_id);
INSERT INTO email_campaign
 SELECT md5(i::text), 'account-' || (i%10), timestamp '2026-01-01' + ((i/20)*interval '1 minute'),
 'Campaign ' || i,null,CASE WHEN i%3=0 THEN 'DRAFT' ELSE 'COMPLETED' END FROM generate_series(1,100000) AS i;
INSERT INTO tag SELECT id,account_id FROM email_campaign;
ANALYZE email_campaign;
ANALYZE tag;
EXPLAIN (ANALYZE,BUFFERS) SELECT id FROM tag WHERE account_id='account-1'
 AND id IN (md5('1'),md5('11'),md5('22'));
EXPLAIN (ANALYZE,BUFFERS) SELECT id,name,created_at FROM email_campaign
 WHERE account_id='account-1' AND (started_at IS NOT NULL OR status IN ('SENDING','PAUSED','COMPLETED'))
 ORDER BY created_at DESC,id DESC LIMIT 21;
EXPLAIN (ANALYZE,BUFFERS) SELECT id,name,created_at FROM email_campaign
 WHERE account_id='account-1' AND (started_at IS NOT NULL OR status IN ('SENDING','PAUSED','COMPLETED'))
 AND (created_at < '2026-01-04' OR (created_at = '2026-01-04' AND id < md5('86401')))
 AND name ILIKE '%31%' ORDER BY created_at DESC,id DESC LIMIT 21;
ROLLBACK;
SQL
