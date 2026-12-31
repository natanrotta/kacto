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
  const rate = Number(process.env.P3_RATE || Math.min(3, count) * 10);
  expect(Number.isInteger(rate) && rate > 0 && rate <= 30).toBe(true);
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
  const fromTickIn: { tick: number; ms: number }[] = [],
    fromTickReply: { tick: number; ms: number }[] = [];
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
  let receiveErrors = 0,
    sendErrors = 0,
    peakPending = 0;
  const skew = process.env.P3_SKEW === "1";
  if (skew) expect(count).toBeGreaterThanOrEqual(3);
  const exchange = async (tick: number, index: number) => {
    // In the skew case, send 80% of traffic to the busiest tenant and
    // 10% to each neighbour. All accounts still submit a full batch.
    const tenant = skew
      ? Math.max(0, (index % 10) - 7)
      : index % devices.length;
    const device = devices[tenant]!;
    const message = inbound(person, { occurredAt: new Date() });
    let sending = false;
    try {
      // Use wall time for scheduled arrivals and window membership only.
      // A 1 ms rounding error alone exceeds 10% on a fast message path.
      const start = Date.now();
      const receiveStart = performance.now();
      await inbox.saveInbound(device, message);
      const receiveMs = performance.now() - receiveStart;
      fromTickIn.push({ tick, ms: Date.now() - tick });
      lag.push(Math.max(0, start - tick));
      receivedAt.push(start);
      inboundTimes.push(receiveMs);
      if ((index + 1) % 10 === 0) {
        await inbox.saveInbound(device, message);
        duplicates++;
      }
      sending = true;
      const before = Date.now();
      const sendStart = performance.now();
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
      const sendMs = performance.now() - sendStart;
      fromTickReply.push({ tick, ms: Date.now() - tick });
      sentAt.push(before);
      outboundTimes.push(sendMs);
    } catch (e) {
      if (sending) sendErrors++;
      else receiveErrors++;
      errors++;
      if (errors === 1) console.warn("Traffic failed", String(e).slice(0, 260));
    }
  };
  // Open loop with bounded memory. A slow response cannot shift the next
  // arrival. If the generator saturates, preserve queued ticks and drain
  // them after the window, including both the lag and the missing work.
  let stopAt = Number.POSITIVE_INFINITY;
  const stream = async (epoch: number) => {
    const pending = new Set<Promise<void>>();
    for (;;) {
      const tick = epoch + Math.floor((cursor * 1000) / rate);
      if (stopped && tick >= stopAt) break;
      if (tick > Date.now()) await pause(tick - Date.now());
      if (stopped && tick >= stopAt) break;
      if (pending.size >= 60) await Promise.race(pending);
      // Stop adding work after the first traffic error. The run still fails
      // all integrity checks and reports the number of exchanges attempted.
      if (receiveErrors || sendErrors) break;
      const task = exchange(tick, cursor++).finally(() => pending.delete(task));
      pending.add(task);
      peakPending = Math.max(peakPending, pending.size);
    }
    await Promise.all(pending);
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
    // Match separate HTTP and worker deployments. Keep the combined mode
    // available for comparison on small installations.
    const separate = process.env.P3_SEPARATE === "1";
    const workers = separate ? 2 : 1;
    let activePeers = 0,
      attempts = 0,
      settled = 0;
    for (let replica = 0; mode !== "control" && replica < workers; replica++) {
      let killed = false;
      // The isolated runner compiles the same entrypoint before seeding.
      // Avoid charging a cold TypeScript loader to the readiness window.
      const compiled = process.env.P3_COMPILED === "1";
      const peer = fork(
        compiled ? "load/consumer.cjs" : "load/consumer.ts",
        [],
        {
          execArgv: compiled ? [] : ["--import", "tsx"],
        },
      );
      const exit = new Promise<number | null>((resolve) =>
        peer.once("exit", resolve),
      );
      cleanup.push(async () => {
        if (!killed && peer.connected) peer.send("stop");
        const kill = setTimeout(() => peer.kill("SIGKILL"), 8000);
        const code = await exit;
        clearTimeout(kill);
        if (!killed && code !== 0)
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
          if (
            typeof msg === "object" &&
            msg !== null &&
            "settled" in msg &&
            "attempts" in msg
          ) {
            attempts += Number(msg.attempts);
            settled += Number(msg.settled);
          }
          if (msg === "active") {
            activePeers++;
            replicaActive = true;
            if (injectCrash && !crashed) {
              killed = crashed = peer.kill("SIGKILL");
            }
          }
        });
      });
    }
    container.registerInstance(DI_TOKENS.JobQueue, {
      enqueue: vi.fn().mockResolvedValue(undefined),
    });
    const now = Date.now();
    running = stream(now);
    let allStartedByMs: number | null = null;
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
            separate
              ? null
              : (account, exec) => processTurn(account, log, exec),
            log,
          ),
        );
      else {
        const boss = new PgBossJobQueue(log);
        cleanup.push(() => boss.stop());
        container.registerInstance(DI_TOKENS.JobQueue, boss);
        if (!separate)
          await boss.work<BulkSignal>(
            BULK_QUEUE,
            { concurrency: 1 },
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
      while (
        !receiveErrors &&
        !sendErrors &&
        done < count &&
        Date.now() < now + 300000
      ) {
        await pause(300);
        // Observe all tenants in the same poll. The elapsed time includes
        // submission and polling latency, so it bounds the last first turn.
        const [progress] = await prisma.$queryRaw<
          { started: number; finished: number }[]
        >`
          SELECT count(DISTINCT account_id) FILTER (WHERE prepared>0)::int AS started,
                 count(finished_at)::int AS finished
          FROM bulk_operation WHERE account_id=ANY(${ids}::text[])`;
        done = progress!.finished;
        if (progress!.started === count) allStartedByMs ??= Date.now() - now;
      }
      finished = Date.now();
    }
    if (!receiveErrors && !sendErrors)
      await pause(Math.max(0, duration - (Date.now() - now)));
    if (!stopped) stopAt = Date.now();
    stopped = true;
    await running;
    clearInterval(timer);
    while (cleanup.length) await cleanup.pop()!();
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
    const [audit] = await prisma.$queryRaw<{ invalid: number }[]>`
      WITH totals AS (
        SELECT a.id,
          (SELECT count(*) FROM bulk_operation b WHERE b.account_id=a.id AND b.finished_at IS NOT NULL AND b.failed=0 AND b.processed=${size}) AS committed,
          (SELECT count(*) FROM contact_tag t WHERE t.account_id=a.id) AS links,
          (SELECT count(DISTINCT e.contact_id) FROM account_event e WHERE e.account_id=a.id AND e.type='contact.tagged') AS changed,
          (SELECT count(*) FROM chat c WHERE c.account_id=a.id AND c.deleted_at IS NULL) AS chats
        FROM account a WHERE a.id=ANY(${ids}::text[])
      )
      SELECT count(*)::int AS invalid FROM totals WHERE chats<>1 OR
        committed<>${mode === "control" ? 0 : 1} OR links<>${mode === "control" ? 0 : size} OR changed<>links`;
    const activeUntil = mode === "control" ? now + duration : finished;
    console.log(
      "MIXED_RESULT",
      JSON.stringify({
        mode,
        skew,
        generated: cursor,
        rate,
        peakPending,
        preparationIntervalMs:
          mode === "bullmq"
            ? Math.min(
                Number(
                  process.env.BULK_PREPARATION_INTERVAL_MS ||
                    process.env.BULK_TURN_INTERVAL_MS ||
                    120,
                ),
                Number(process.env.BULK_TURN_INTERVAL_MS || 120),
              )
            : null,
        turnIntervalMs:
          mode === "bullmq"
            ? Number(process.env.BULK_TURN_INTERVAL_MS || 120)
            : null,
        // Keep the initial request burst and the final commits visible
        // independently of full-window percentiles.
        windows: Array.from(
          { length: Math.ceil((activeUntil - now) / 10000) },
          (_, index) => {
            const from = now + index * 10000,
              until = Math.min(from + 10000, activeUntil);
            const within = (ms: number) => ms >= from && ms < until;
            return {
              at: index * 10,
              finished: rows.filter(
                (r) => r.finished_at && within(+r.finished_at),
              ).length,
              received: stats(
                inboundTimes.filter((_, i) => within(receivedAt[i]!)),
              ).p95,
              sent: stats(outboundTimes.filter((_, i) => within(sentAt[i]!)))
                .p95,
            };
          },
        ),
        receiveErrors,
        sendErrors,
        count,
        size,
        ceiling,
        replicaActive,
        separate,
        activePeers,
        attempts,
        settled,
        crashed,
        done,
        accepted,
        allStartedByMs,
        elapsed: finished - now,
        invalidAccounts: audit?.invalid,
        arrivalLag: stats(lag),
        // Include time spent waiting in the generator, matching by stream
        // rather than zipping arrays completed in different orders.
        scheduledIn: stats(
          fromTickIn.filter((v) => v.tick < activeUntil).map((v) => v.ms),
        ),
        scheduledReply: stats(
          fromTickReply.filter((v) => v.tick < activeUntil).map((v) => v.ms),
        ),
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
    if (mode !== "control" && count >= 50) expect(activePeers).toBe(workers);
    if (injectCrash) expect(crashed).toBe(true);
    if (mode !== "control") expect(allStartedByMs).not.toBeNull();
    expect(receivedAt).toHaveLength(cursor);
    expect(sentAt).toHaveLength(cursor);
    expect(duplicates).toBe(Math.floor(cursor / 10));
    expect(errors).toBe(0);
    expect(log.error.mock.calls.length).toBe(0);
    expect(audit?.invalid).toBe(0);
    expect(chats).toBe(count);
    expect(stored).toBe(count + inboundTimes.length + outboundTimes.length);
    expect(done).toBe(mode === "control" ? 0 : count);
    expect(events).toBe(expected);
    expect(links).toBe(expected);
  } finally {
    if (!stopped) stopAt = Date.now();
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
