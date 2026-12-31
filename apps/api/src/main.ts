import "reflect-metadata";
import { startBulkRecovery } from "@modules/bulk/infrastructure/worker/bulk-recovery";
import { startBullSignals } from "@modules/bulk/infrastructure/worker/bulk-signals";
import "@core/container";
import { errorReporter, initErrorReporter } from "@core/service/error-reporter";

initErrorReporter();

import http from "node:http";
import { app } from "@core/http";
import { logger } from "@core/http/logger";
import { env } from "@core/config";
import { container } from "@core/container";
import { startBackgroundJobs } from "@core/service/background/background-jobs";
import {
  buildShutdownPlan,
  installGracefulShutdown,
} from "@core/service/lifecycle";

import { prisma } from "@core/database/prisma/prisma-client";
import { DI_TOKENS } from "@core/container/tokens";
import { PgBossJobQueue } from "@core/provider/queue";
import { HistorySyncTracker } from "@modules/devices/application/service/history-sync-tracker.service";
import { ErrorCodes } from "@shared/error/error-codes";
import { readiness } from "@core/service/readiness";

const state = { registered: env.PROCESS_ROLE === "http", draining: false };
const check = readiness(state, async () => {
  await prisma.$queryRaw`SELECT 1`;
});
const server = http.createServer((req, res) => {
  if (req.url === "/readyz") {
    void check().then((ok) => {
      res.writeHead(ok ? 200 : 503);
      res.end(ok ? "ready" : "unavailable");
    });
    return;
  }
  if (env.PROCESS_ROLE === "worker") {
    const alive = req.url === "/healthz";
    res.writeHead(alive ? 200 : 404);
    res.end(alive ? "ok" : "");
    return;
  }
  app(req, res);
});
// Flip readiness before waiting for requests and streaming clients to drain.
const draining = () => {
  state.draining = true;
};
process.once("SIGTERM", draining);
process.once("SIGINT", draining);
server.on("close", () => {
  state.draining = true;
});

// A no-op until the jobs start.
let stopBackgroundJobs: () => Promise<void> = async () => {};

// Installed BEFORE boot so a crash during startup still tears down cleanly.
installGracefulShutdown({
  logger,
  timeoutMs: env.SHUTDOWN_TIMEOUT_MS,
  report: (error) => errorReporter.notify(error),
  plan: buildShutdownPlan({
    container,
    server,
    stopBackgroundJobs: () => stopBackgroundJobs(),
  }),
});

// The WhatsApp sessions live in apps/connector: nothing here opens a socket, so
// this process can restart at any time. The background jobs keep their state
// in Postgres (pg-boss), so another process of the API can run them too.
if (env.PROCESS_ROLE !== "http") {
  stopBackgroundJobs = startBackgroundJobs(() => {
    state.registered = true;
  });
} else {
  const stopPressure = startBulkRecovery(logger, true);
  const stopSignals = env.BULK_REDIS_URL
    ? startBullSignals(env.BULK_REDIS_URL, null, logger)
    : undefined;
  stopBackgroundJobs = async () => {
    await stopPressure();
    await stopSignals?.();
    await container
      .resolve<HistorySyncTracker>(DI_TOKENS.HistorySyncTracker)
      .stopAll(ErrorCodes.HISTORY_SYNC_UNAVAILABLE, new Date());
    await container.resolve(PgBossJobQueue).stop();
  };
}

server.listen(env.API_PORT, () => {
  logger.info(
    {
      role: env.PROCESS_ROLE,
      port: env.API_PORT,
      environment: env.NODE_ENV,
      whatsappEnabled: env.WHATSAPP_ENABLED,
    },
    "Server started",
  );
});
