// Only launched over IPC by the disposable CRM load test.
import "reflect-metadata";
import { container, DI_TOKENS } from "@core/container";
import { PgBossJobQueue } from "@core/provider/queue/pg-boss-job-queue";
import { reportPressure } from "@core/database/channel-pressure";
import { prisma } from "@core/database/prisma/prisma-client";
import { BULK_QUEUE } from "@modules/bulk/infrastructure/repository/prisma-bulk-store";
import { processTurn } from "@modules/bulk/infrastructure/worker/bulk-worker";
import {
  startBullSignals,
  type BulkSignal,
} from "@modules/bulk/infrastructure/worker/bulk-signals";

async function run() {
  const db = new URL(process.env.API_TEST_DATABASE_URL!);
  const url = process.env.P3_TEST_REDIS!;
  const mode = process.env.P3_DRIVER;
  if (
    !process.send ||
    !["127.0.0.1", "localhost"].includes(db.hostname) ||
    !/^\/kacto_test\d+$/.test(db.pathname) ||
    db.href !== process.env.DATABASE_URL ||
    !["pg-boss", "bullmq"].includes(mode!) ||
    (mode === "bullmq" && new URL(url).hostname !== "127.0.0.1")
  )
    throw new Error("requires disposable CRM load runner");
  const log = {
    info() {},
    warn() {},
    debug() {},
    error() {
      process.send?.("workerError");
    },
  };
  let attempts = 0,
    settled = 0;
  const handle = async (
    accountId: string,
    {
      generation,
      preparationOnly,
    }: { generation: number; preparationOnly?: boolean },
  ) => {
    attempts++;
    await processTurn(accountId, log, {
      driver: mode!,
      generation,
      preparationOnly,
    });
    if (++settled === 1) process.send?.("active");
  };
  let stop: () => Promise<void>;
  if (mode === "bullmq") {
    stop = startBullSignals(url, handle, log);
  } else {
    const q = new PgBossJobQueue(log);
    container.registerInstance(DI_TOKENS.JobQueue, q);
    await q.work<BulkSignal>(BULK_QUEUE, { concurrency: 1 }, (msg) =>
      handle(msg.accountId, msg),
    );
    stop = () => q.stop();
  }
  // The harness elects a single coordinator in the parent. Workers still
  // contribute their own pool pressure, as in separate deployments.
  await reportPressure(prisma);
  const pressure = setInterval(
    () => void reportPressure(prisma).catch(() => log.error()),
    5000,
  );
  process.once("disconnect", () => process.exit(1));
  process.once("message", async () => {
    clearInterval(pressure);
    await stop();
    await prisma.$disconnect();
    process.send?.({ attempts, settled }, () => process.exit(0));
  });
  process.send("ready");
}
run().catch((error) => {
  console.error(error.name, error.message?.slice(0, 160));
  process.exit(1);
});
