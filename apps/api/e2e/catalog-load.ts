import "reflect-metadata";
import { rollout } from "./rollout";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PAGE_MEDIA_TYPE } from "@kacto/shared-types";
import { env } from "@core/config";
import { prisma } from "@core/database/prisma/prisma-client";
import { startTraffic } from "./traffic";

async function seed(account_id: string) {
  const device = await prisma.device.create({
    data: { account_id, name: "Test", signing_secret: randomUUID() },
  });
  const group = await prisma.pipeline_group.create({
    data: {
      account_id,
      name: "Main",
      color: "blue",
      emoji: "🔥",
      position: 0,
      is_default: true,
    },
  });
  const pipeline = await prisma.pipeline.create({
    data: { account_id, group_id: group.id, name: "Main", position: 0 },
  });
  const stage = await prisma.pipeline_stage.create({
    data: {
      account_id,
      pipeline_id: pipeline.id,
      name: "Start",
      color: "blue",
      kind: "ENTRY",
      position: 0,
    },
  });
  await prisma.pipeline_stage.create({
    data: {
      account_id,
      pipeline_id: pipeline.id,
      name: "End",
      color: "blue",
      kind: "EXIT",
      position: 1,
    },
  });
  await prisma.pipeline.createMany({
    data: Array.from({ length: 100 }, (_, i) => ({
      account_id,
      group_id: group.id,
      name: "Board " + i,
      position: i + 1,
    })),
  });
  const batches: number[] = [];
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    await prisma.$executeRaw`
 WITH people AS (
 INSERT INTO contact(account_id,name,source)
 SELECT ${account_id},'Test '||n,'IMPORT' FROM generate_series(${i * 1000 + 1}::int,${(i + 1) * 1000}::int) n
 RETURNING id,account_id,name
 ), conversations AS (
 INSERT INTO chat(account_id,contact_id,device_id,jid,last_message_at)
 SELECT account_id,id,${device.id},substring(name from 6)||'@s.whatsapp.net',now() FROM people
 )
 INSERT INTO deal(account_id,pipeline_id,stage_id,contact_id,position)
 SELECT account_id,${pipeline.id},${stage.id},id,lpad(substring(name from 6),10,'0') FROM people`;
    batches.push(performance.now() - start);
  }
  report("seed-1000", batches);
  return {
    path: "/pipeline/pipelines/" + pipeline.id + "/deals/list",
    body: { stageId: stage.id, limit: 20 },
  };
}
function report(label: string, times: number[], extra: object = {}) {
  times.sort((a, b) => a - b);
  process.stdout.write(
    JSON.stringify({
      label,
      samples: times.length,
      p95: Math.ceil(times[Math.ceil(times.length * 0.95) - 1]!),
      ...extra,
    }) + "\n",
  );
}

async function run() {
  const url = new URL(env.DATABASE_URL);
  assert.equal(env.NODE_ENV, "local");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/kacto_load");
  assert.equal(url.search, "?schema=public");
  assert.equal(await prisma.account.count(), 0);
  for (const key of ["WHATSAPP_QR", "PIPELINE"])
    await prisma.feature.upsert({
      where: { key },
      create: { key, active: true },
      update: { active: true },
    });
  const traffic = await startTraffic();
  try {
    const board = await seed(traffic.accountId);
    if (process.argv.includes("--rollout")) {
      await rollout(traffic, board);
      return;
    }
    const endpoints = [
      { label: "board", method: "POST", ...board },
      {
        label: "inbox",
        method: "POST",
        path: "/chats/list",
        body: { limit: 20 },
      },
      {
        label: "navigation",
        method: "GET",
        path: "/pipeline/groups",
        body: undefined,
      },
      {
        label: "write",
        method: "PUT",
        path: "/auth/profile",
        body: { name: "Test" },
      },
    ];
    for (const endpoint of endpoints) {
      const { method, path, body, label } = endpoint;
      async function measure() {
        const result = await traffic.measure(
          method,
          path,
          label === "write" ? { name: randomUUID() } : body,
          PAGE_MEDIA_TYPE,
        );
        if (label !== "write") {
          const page = result.data as {
            items: { pipelines: unknown[] }[];
            meta: { nextCursor: string };
          };
          assert.equal(
            label === "navigation"
              ? page.items.flatMap((g) => g.pipelines).length
              : page.items.length,
            20,
            label + " cardinality",
          );
          assert(page.meta.nextCursor, label + " continuation");
        }
        return result;
      }
      await measure();
      const samples = [];
      let sessions = 0,
        active = 0;
      for (let i = 0; i < 10; i++) {
        const burst = Promise.all(Array.from({ length: 4 }, measure));
        const [pool] = await prisma.$queryRaw<
          { total: number; busy: number }[]
        >`SELECT count(*)::int total,count(*) FILTER(WHERE state='active')::int busy FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend'`;
        sessions = Math.max(sessions, pool!.total);
        active = Math.max(active, pool!.busy);
        samples.push(...(await burst));
      }
      const budget = { board: 15, inbox: 12, navigation: 6, write: 5 }[label];
      assert(
        budget &&
          samples.every(
            (s) => s.sql !== null && s.sql <= budget && s.bytes < 16384,
          ),
      );
      assert(sessions <= env.DATABASE_POOL_MAX);
      report(
        label,
        samples.map((s) => s.ms),
        {
          sqlMax: Math.max(...samples.map((s) => s.sql!)),
          bytesMax: Math.max(...samples.map((s) => s.bytes)),
          sessions,
          active,
          poolMax: env.DATABASE_POOL_MAX,
          rssMiB: Math.ceil(process.memoryUsage.rss() / 1048576),
        },
      );
    }
  } finally {
    traffic.close();
    await prisma.$disconnect();
  }
}
run()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    process.stderr.write(
      (error instanceof Error ? error.name : "Load failed") + "\n",
    );
    process.exit(1);
  });
