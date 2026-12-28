// Only a disposable PostgreSQL database. All test tables are rolled back.
const { Client } = require("pg");
const { performance } = require("node:perf_hooks");
async function main() {
  const url = new URL(process.env.DATABASE_URL);
  if (url.hostname !== "127.0.0.1" || !url.pathname.startsWith("/audit_"))
    throw Error("Use an isolated local audit database");
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  const q = (sql, args) => client.query(sql, args);
  try {
    for (const n of [100000, 1000000]) {
      await q("BEGIN");
      await q(
        "CREATE TABLE sample_event (LIKE public.account_event INCLUDING ALL)",
      );
      await q(
        "DROP INDEX IF EXISTS sample_event_account_id_chat_id_type_ordinal_idx",
      );
      await q("SET LOCAL plan_cache_mode=force_generic_plan");
      const insert = (start, size) =>
        q(`INSERT INTO sample_event (id,account_id,type,chat_id,occurred_at,source,ordinal,seq,published_at,payload)
 SELECT gen_random_uuid()::text,md5(CASE WHEN i%10=0 THEN (i%101)::text ELSE 'primary' END),
 CASE WHEN i%4=0 THEN 'deal.updated' ELSE 'chat.message_received' END,
 CASE WHEN i%4<>0 THEN md5((i%5000)::text) END, now() - i*interval '1s','system',i,i,now(),jsonb_build_object('text',repeat('a',120))
 FROM generate_series(${start},${start + size - 1}) i`);
      await insert(1, n);
      for (const [kind, definition] of [
        ["base", ""],
        [
          "partial",
          "(account_id,chat_id,ordinal) WHERE type='chat.message_received'",
        ],
        ["cover", "(account_id, chat_id, type, ordinal)"],
      ]) {
        if (definition)
          await q("CREATE INDEX candidate ON sample_event " + definition);
        await q("ANALYZE sample_event");
        await q("SAVEPOINT measure");
        const before = (await q("select pg_current_wal_insert_lsn() lsn"))
          .rows[0].lsn;
        const t = performance.now();
        await insert(n + 1, 5000);
        const rate = Math.round(5000000 / (performance.now() - t));
        const wal = (
          await q(
            "select pg_wal_lsn_diff(pg_current_wal_insert_lsn(),$1) bytes",
            [before],
          )
        ).rows[0].bytes;
        await q("ROLLBACK TO SAVEPOINT measure");
        const size = definition
          ? (await q("select pg_relation_size('candidate') bytes")).rows[0]
              .bytes
          : 0;
        await q(
          "PREPARE probe(text,text,text,bigint) AS SELECT id FROM sample_event WHERE account_id=$1 AND chat_id=$2 AND type=$3 AND ordinal>$4 LIMIT 1",
        );
        for (const [account, chat] of [
          ["primary", 3],
          ["10", 10],
        ]) {
          for (const cutoff of [0, n]) {
            const sql = `EXECUTE probe(md5('${account}'),md5('${chat}'),'chat.message_received',${cutoff})`;
            const plan = (
              await q("EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) " + sql)
            ).rows[0]["QUERY PLAN"][0].Plan;
            const times = [];
            for (let i = 0; i < 21; i++) {
              const t = performance.now();
              await q(sql);
              times.push(performance.now() - t);
            }
            console.log(
              JSON.stringify({
                n,
                kind,
                account,
                hit: cutoff === 0,
                blocks: plan["Shared Hit Blocks"] + plan["Shared Read Blocks"],
                p95: +times
                  .slice(1)
                  .sort((a, b) => a - b)[18]
                  .toFixed(3),
                rate,
                wal,
                size,
              }),
            );
          }
        }
        await q("DEALLOCATE probe");
        if (definition) await q("DROP INDEX candidate");
      }
      await q("ROLLBACK");
    }
  } finally {
    await client.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
