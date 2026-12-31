import { createServer, createConnection, type Socket } from "node:net";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { container, DI_TOKENS } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { PgBossJobQueue } from "@core/provider/queue/pg-boss-job-queue";
import { mockLoggerProvider } from "@test/mocks";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { BULK_QUEUE } from "@modules/bulk/infrastructure/repository/prisma-bulk-store";
import { recoverReady } from "@modules/bulk/infrastructure/worker/bulk-recovery";
import { processTurn } from "@modules/bulk/infrastructure/worker/bulk-worker";
import {
  startBullSignals,
  sendBullSignal,
  type BulkSignal,
} from "@modules/bulk/infrastructure/worker/bulk-signals";

// Cut only the test producer's connection. Nothing is stopped or flushed in
// Redis. Run against the dedicated disposable pair used by crm.load.ts.
it("loses a Redis wake, changes generation, drains with pg-boss and resumes on BullMQ", async () => {
  const db = new URL(process.env.API_TEST_DATABASE_URL!);
  const redis = new URL(process.env.P3_TEST_REDIS!);
  expect(db.hostname).toBe("127.0.0.1");
  expect(db.pathname).toMatch(/^\/kacto_test\d+$/);
  expect(db.href).toBe(process.env.DATABASE_URL);
  expect(redis.hostname).toBe("127.0.0.1");
  expect(redis.protocol).toBe("redis:");
  expect(await prisma.account.count()).toBe(0);
  const initial = await prisma.bulk_executor.findUniqueOrThrow({
    where: { id: 1 },
  });
  const sockets = new Set<Socket>();
  let offline = false;
  const proxy = createServer((client) => {
    if (offline) {
      client.destroy();
      return;
    }
    const upstream = createConnection({
      host: redis.hostname,
      port: Number(redis.port) || 6379,
    });
    for (const s of [client, upstream]) {
      sockets.add(s);
      s.on("error", () => s.destroy());
      s.on("close", () => {
        sockets.delete(s);
        client.destroy();
        upstream.destroy();
      });
    }
    client.pipe(upstream).pipe(client);
  });
  proxy.listen(0, "127.0.0.1");
  await once(proxy, "listening");
  const address = proxy.address();
  if (!address || typeof address === "string")
    throw new Error("local proxy unavailable");
  const url = "redis://127.0.0.1:" + address.port;
  const accountId = randomUUID(),
    userId = randomUUID(),
    contactId = randomUUID(),
    tagId = randomUUID();
  const service = container.resolve(BulkOperations),
    log = mockLoggerProvider();
  const boss = new PgBossJobQueue(log);
  const owner = { accountId, userId };
  const select = { account_id: accountId };
  const change = (driver: string) =>
    prisma.bulk_executor.update({
      where: { id: 1 },
      data: {
        driver,
        sampled_at: null,
        max_slots: 2,
        slots: 2,
        pressure: false,
      },
    });
  const submit = (action: "addTag" | "removeTag") =>
    service.submit(
      { ...owner, requestKey: action },
      { type: "contacts", input: { contactIds: [contactId], tagId, action } },
    );
  const links = () => prisma.contact_tag.count({ where: select });
  let close = startBullSignals(url, null, log);
  let stopped: PromiseSettledResult<void>[] = [];
  try {
    await prisma.account.create({ data: { id: accountId, name: "recovery" } });
    await prisma.user.create({
      data: {
        id: userId,
        ...select,
        name: "Local",
        email: userId + "@example.org",
        memberships: { create: { ...select, role: "ADMIN" } },
      },
    });
    await prisma.contact.create({
      data: { id: contactId, ...select, name: "Local", source: "MANUAL" },
    });
    await prisma.tag.create({
      data: { id: tagId, ...select, label: "Local", color: "blue" },
    });
    const previous = await change("bullmq");
    await vi.waitFor(() => sendBullSignal(accountId, previous.generation), {
      timeout: 5000,
    });
    offline = true;
    for (const s of sockets) s.destroy();
    await pause(200);
    await expect(
      sendBullSignal(accountId, previous.generation),
    ).rejects.toThrow();
    const queued = await submit("addTag");
    expect(queued.status).toBe("queued");
    expect(await links()).toBe(0);
    await close();
    // Restart with Redis still unreachable. No enqueuer or shutdown may
    // wait for the initial connection.
    close = startBullSignals(url, null, log);
    await expect(
      sendBullSignal(accountId, previous.generation),
    ).rejects.toThrow();
    await close();
    offline = false;
    const current = await change("pg-boss");
    expect(current.generation).toBeGreaterThan(previous.generation);
    await processTurn(accountId, log, previous);
    expect(await links()).toBe(0);
    container.registerInstance(DI_TOKENS.JobQueue, boss);
    await boss.work<BulkSignal>(
      BULK_QUEUE,
      { concurrency: 1 },
      ({ accountId, generation }) =>
        processTurn(accountId, log, { driver: "pg-boss", generation }),
    );
    await recoverReady();
    await vi.waitFor(async () => expect(await links()).toBe(1), {
      timeout: 12000,
    });
    const next = await change("bullmq");
    close = startBullSignals(
      url,
      (tenant, exec) => processTurn(tenant, log, exec),
      log,
    );
    await vi.waitFor(() => sendBullSignal(accountId, previous.generation), {
      timeout: 5000,
    });
    expect(next.generation).toBeGreaterThan(current.generation);
    const second = await submit("removeTag");
    await vi.waitFor(async () => expect(await links()).toBe(0), {
      timeout: 9000,
    });
    expect((await submit("removeTag")).id).toBe(second.id);
    expect(
      await prisma.bulk_operation.count({
        where: { ...select, finished_at: { not: null }, failed: 0 },
      }),
    ).toBe(2);
    expect(
      await prisma.account_event.count({
        where: {
          ...select,
          type: { in: ["contact.tagged", "contact.untagged"] },
        },
      }),
    ).toBe(2);
  } finally {
    offline = false;
    stopped = await Promise.allSettled([close(), boss.stop()]);
    for (const s of sockets) s.destroy();
    proxy.close();
    await prisma.bulk_executor.update({
      where: { id: 1 },
      data: {
        driver: initial.driver,
        slots: initial.slots,
        max_slots: initial.max_slots,
        sampled_at: initial.sampled_at,
        pressure: initial.pressure,
        stable_since: initial.stable_since,
        previous_rate: initial.previous_rate,
      },
    });
    await prisma.account.deleteMany({ where: { id: accountId } });
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  for (const result of stopped)
    if (result.status === "rejected") throw result.reason;
}, 45000);
