import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { container, DI_TOKENS } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { mockLoggerProvider } from "@test/mocks";
import { PgBossJobQueue } from "@core/provider/queue/pg-boss-job-queue";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { BULK_QUEUE } from "@modules/bulk/infrastructure/repository/prisma-bulk-store";
import { processTurn } from "@modules/bulk/infrastructure/worker/bulk-worker";
import {
  startBullSignals,
  type BulkSignal,
} from "@modules/bulk/infrastructure/worker/bulk-signals";
import { recoverReady } from "@modules/bulk/infrastructure/worker/bulk-recovery";
import {
  seedOfficial,
  identity,
  inbound,
} from "@modules/whatsapp-official/test/official.seed";
import { PrismaOfficialInboxRepository } from "@modules/whatsapp-official/infrastructure/repository/prisma-official-inbox.repository";
import { PrismaOfficialSendsRepository } from "@modules/whatsapp-official/infrastructure/repository/prisma-official-sends.repository";
import { setTimeout as pause } from "node:timers/promises";
import { it, expect, vi } from "vitest";

function stats(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    n: values.length,
    p50: sorted[Math.ceil(values.length * 0.5) - 1],
    p95: sorted[Math.ceil(values.length * 0.95) - 1],
    max: sorted.at(-1),
  };
}

it("compares a burst with the same message path on a disposable database", async () => {
  const db = new URL(process.env["API_TEST_DATABASE_URL"]!);
  expect(["127.0.0.1", "localhost"]).toContain(db.hostname);
  expect(db.pathname).toMatch(/^\/kacto_test\d+$/);
  expect(process.env["DATABASE_URL"]).toBe(db.href);
  const mode = process.env["P3_DRIVER"];
  expect(["control", "bullmq", "pg-boss"]).toContain(mode);
  const url = process.env["P3_TEST_REDIS"]!;
  if (mode === "bullmq") expect(new URL(url).hostname).toBe("127.0.0.1");
  const count = Number(process.env["P3_ACCOUNTS"] || 100);
  const size = Number(process.env["P3_SIZE"] || 1000);
  const duration = Number(process.env["P3_SECONDS"] || 30) * 1000;
  const ceiling = Number(process.env["P3_SLOTS"] || 2);
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(100);
  expect(size).toBeGreaterThan(0);
  expect(size).toBeLessThanOrEqual(1000);
  expect([1, 2, 3, 4]).toContain(ceiling);
  expect(await prisma.account.count()).toBe(0);
  const log = mockLoggerProvider();
  const service = container.resolve(BulkOperations);
  const accounts = [] as {
    accountId: string;
    userId: string;
    tag: string;
    ids: string[];
  }[];
  const state = await prisma.bulk_executor.findUniqueOrThrow({
    where: { id: 1 },
  });
  const inboundTimes: number[] = [],
    outboundTimes: number[] = [];
  const receivedAt: number[] = [],
    sentAt: number[] = [],
    lag: number[] = [];
  let stopped = false,
    errors = 0,
    duplicates = 0;
  const inbox = new PrismaOfficialInboxRepository(),
    sends = new PrismaOfficialSendsRepository();
  const devices: Awaited<ReturnType<typeof seedOfficial>>[] = [];
  let cursor = 0;
  const person = identity("BR.1", "5511");
  const outgoing = {
    type: "text" as const,
    text: { body: "oi", preview_url: true },
  };
  const stream = async () => {
    let tick = Date.now();
    while (!stopped) {
      await pause(Math.max(0, tick - Date.now()));
      const device = devices[cursor++ % devices.length]!;
      const message = inbound(person, { occurredAt: new Date() });
      try {
        const start = Date.now();
        await inbox.saveInbound(device, message);
        lag.push(Math.max(0, start - tick));
        receivedAt.push(start);
        inboundTimes.push(Date.now() - start);
        if (inboundTimes.length % 10 === 0) {
          await inbox.saveInbound(device, message);
          duplicates++;
        }
        const before = Date.now();
        const { message: reply } = await sends.begin({
          ...device,
          to: { phone: "5511" },
          idempotencyKey: randomUUID(),
          requestHash: "h",
          source: "dashboard",
          sentByUserId: null,
          outgoing,
          content: { text: "oi" },
          hasMedia: false,
          media: null,
          templateId: null,
          replyToMessageId: null,
          now: new Date(),
        });
        await sends.complete(
          { ...device, id: reply.id, outgoing },
          {
            waMessageId: "wamid." + randomUUID(),
            phone: "5511",
            bsuid: "BR.1",
          },
        );
        sentAt.push(before);
        outboundTimes.push(Date.now() - before);
      } catch (e) {
        errors++;
        if (errors === 1)
          console.warn("Traffic failed", String(e).slice(0, 260));
      }
      tick += 100;
    }
  };
  const cleanup: (() => Promise<void>)[] = [];
  let replicaActive = false,
    crashed = false;
  const injectCrash = process.env.P3_KILL === "1";
  let running: Promise<void> | undefined, timer: NodeJS.Timeout | undefined;
  const driver = mode === "bullmq" ? "bullmq" : "pg-boss";
  try {
    const changes = await prisma.bulk_executor.update({
      where: { id: 1 },
      data: {
        driver,
        generation: { increment: 1 },
        pressure: false,
        slots: Math.min(2, ceiling),
        max_slots: ceiling,
        stable_since: new Date(),
        sampled_at: null,
      },
    });
    for (let i = 0; i < count; i++) {
      const device = await seedOfficial();
      devices.push(device);
      const accountId = device.accountId,
        userId = randomUUID(),
        tag = randomUUID();
      const ids = Array.from({ length: size }, () => randomUUID());
      await inbox.saveInbound(
        device,
        inbound(person, { occurredAt: new Date() }),
      );
      accounts.push({ accountId, userId, tag, ids });
      await prisma.user.create({
        data: {
          id: userId,
          account_id: accountId,
          name: "P3",
          email: userId + "@example.org",
          memberships: { create: { account_id: accountId, role: "ADMIN" } },
        },
      });
      await prisma.tag.create({
        data: {
          account_id: accountId,
          id: tag,
          label: "Sample",
          color: "blue",
        },
      });
      await prisma.contact.createMany({
        data: ids.map((id) => ({
          account_id: accountId,
          name: "Sample",
          source: "MANUAL" as const,
          id,
        })),
      });
    }
    const ids = accounts.map((a) => a.accountId);
    await prisma.$executeRaw`ANALYZE contact,chat,device,message,account_event,contact_tag,bulk_operation`;
    const submit = ({
      accountId,
      userId,
      ids,
      tag,
    }: (typeof accounts)[number]) =>
      service.submit(
        { accountId, userId, requestKey: "load" },
        {
          type: "contacts",
          input: { action: "addTag", tagId: tag, contactIds: ids },
        },
      );
    // Two separate processes with independent pools. Stage a lost wake-up.
    if (mode !== "control") {
      const peer = fork("load/consumer.ts", [], {
        execArgv: ["--import", "tsx"],
      });
      const exit = new Promise<number | null>((resolve) =>
        peer.once("exit", resolve),
      );
      cleanup.push(async () => {
        if (!crashed && peer.connected) peer.send("stop");
        const kill = setTimeout(() => peer.kill("SIGKILL"), 8000);
        const code = await exit;
        clearTimeout(kill);
        if (!crashed && code !== 0)
          throw new Error("replica exited unexpectedly");
      });
      await new Promise<void>((resolve, reject) => {
        const limit = setTimeout(
          () => reject(new Error("replica timed out")),
          20000,
        );
        peer.once("exit", () => {
          clearTimeout(limit);
          reject(new Error("replica failed"));
        });
        peer.on("message", (msg) => {
          if (msg === "ready") {
            clearTimeout(limit);
            resolve();
          }
          if (msg === "workerError") errors++;
          if (msg === "active") {
            replicaActive = true;
            if (injectCrash) {
              crashed = peer.kill("SIGKILL");
            }
          }
        });
      });
    }
    container.registerInstance(DI_TOKENS.JobQueue, {
      enqueue: vi.fn().mockResolvedValue(undefined),
    });
    const now = Date.now();
    running = Promise.all(
      Array.from({ length: Math.min(3, count) }, () => stream()),
    ).then(() => {});
    let accepted = 0,
      done = 0,
      finished = now;
    if (mode !== "control") {
      const [first, ...remaining] = accounts;
      await submit(first!);
      await processTurn(first!.accountId, log, {
        driver,
        generation: changes.generation - 1,
      });
      expect(
        await prisma.contact_tag.count({
          where: { account_id: first!.accountId },
        }),
      ).toBe(0);
      if (mode === "bullmq")
        cleanup.push(
          startBullSignals(
            url,
            (account, exec) => processTurn(account, log, exec),
            log,
          ),
        );
      else {
        const boss = new PgBossJobQueue(log);
        cleanup.push(() => boss.stop());
        container.registerInstance(DI_TOKENS.JobQueue, boss);
        await boss.work<BulkSignal>(
          BULK_QUEUE,
          { concurrency: 4 },
          ({ accountId, generation }) =>
            processTurn(accountId, log, { driver: "pg-boss", generation }),
        );
      }
      await pause(250);
      await recoverReady();
      timer = setInterval(() => {
        void recoverReady().catch(() => errors++);
      }, 5000);
      await Promise.all(remaining.map((a) => submit(a)));
      accepted = Date.now() - now;
      while (done < count && Date.now() < now + 300000) {
        await pause(300);
        done = await prisma.bulk_operation.count({
          where: { account_id: { in: ids }, finished_at: { not: null } },
        });
      }
      finished = Date.now();
    }
    await pause(Math.max(0, duration - (Date.now() - now)));
    stopped = true;
    await running;
    const rows = await prisma.bulk_operation.findMany({
      where: { account_id: { in: ids } },
      select: { created_at: true, finished_at: true, failed: true },
    });
    const times = rows.map(
      (r) => (r.finished_at?.getTime() ?? Date.now()) - r.created_at.getTime(),
    );
    const events = await prisma.account_event.count({
      where: { account_id: { in: ids }, type: "contact.tagged" },
    });
    const links = await prisma.contact_tag.count({
      where: { account_id: { in: ids } },
    });
    const chats = await prisma.chat.count({
      where: { account_id: { in: ids }, deleted_at: null },
    });
    const stored = await prisma.message.count({
      where: { account_id: { in: ids } },
    });
    const expected = mode === "control" ? 0 : count * size;
    console.log(
      "MIXED_RESULT",
      JSON.stringify({
        mode,
        count,
        size,
        ceiling,
        replicaActive,
        crashed,
        done,
        accepted,
        elapsed: finished - now,
        arrivalLag: stats(lag),
        concurrentIn: stats(
          inboundTimes.filter(
            (_, i) =>
              receivedAt[i]! < (mode === "control" ? now + duration : finished),
          ),
        ),
        concurrentOut: stats(
          outboundTimes.filter(
            (_, i) =>
              sentAt[i]! < (mode === "control" ? now + duration : finished),
          ),
        ),
        operations: stats(times),
        inbound: stats(inboundTimes),
        outbound: stats(outboundTimes),
        chats,
        stored,
        duplicates,
        failed: rows.filter((r) => r.failed).length,
        errors,
        workerErrors: log.error.mock.calls.length,
        events,
        links,
      }),
    );
    if (mode !== "control" && count >= 50) expect(replicaActive).toBe(true);
    if (injectCrash) expect(crashed).toBe(true);
    expect(errors).toBe(0);
    expect(log.error.mock.calls.length).toBe(0);
    expect(chats).toBe(count);
    expect(stored).toBe(count + inboundTimes.length + outboundTimes.length);
    expect(done).toBe(mode === "control" ? 0 : count);
    expect(events).toBe(expected);
    expect(links).toBe(expected);
  } finally {
    stopped = true;
    await running;
    clearInterval(timer);
    for (const stop of cleanup) await stop();
    await prisma.bulk_executor.update({
      where: { id: 1 },
      data: {
        driver: state.driver,
        generation: { increment: 1 },
        max_slots: state.max_slots,
        slots: state.slots,
        pressure: state.pressure,
        previous_rate: state.previous_rate,
        stable_since: state.stable_since,
        sampled_at: state.sampled_at,
      },
    });

    for (const { accountId, userId } of accounts) {
      await prisma.account.delete({ where: { id: accountId } });
      await prisma.user.deleteMany({ where: { id: userId } });
    }
  }
}, 500000);
