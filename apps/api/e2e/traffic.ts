import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { container, DI_TOKENS } from "@core/container";
import { env } from "@core/config";
import { prisma } from "@core/database/prisma/prisma-client";
import { logger } from "@core/http/logger";
import type { IMailProvider } from "@shared/provider";

// Control and loaded phases use the same synthetic user, Express server and DB
// pool as the workers. Only the mailbox and destination are test doubles.
export async function startTraffic() {
  assert.equal(env.REDIS_HOST, "127.0.0.1");
  assert(env.REDIS_PORT > 1024);
  assert(
    !env.RESEND_API_KEY &&
      !env.MILLIONSEND_MAIL_API_KEY &&
      !env.WHATSAPP_ENABLED,
  );
  const email = "load-" + randomUUID() + "@example.com";
  let pin: string | undefined;
  container.registerInstance<IMailProvider>(DI_TOKENS.MailProvider, {
    async send({ to, text }) {
      if (to === email) pin = /: ([0-9]{6})$/m.exec(text)?.[1];
    },
  });
  const { app } = await import("../src/core/http/index.js");
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port + "/api";
  const headers = new Headers({ "Content-Type": "application/json" });
  const request = async (
    method: string,
    path: string,
    body?: object,
    previousPort?: number,
  ) => {
    const origin = previousPort ? `http://127.0.0.1:${previousPort}/api` : base;
    const response = await fetch(origin + path, {
      method,
      headers,
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    assert(response.ok, `${method} ${path}: ${response.status}`);
    return response;
  };
  async function authorize(response: Response) {
    const { data } = (await response.json()) as {
      data: { token: string; csrfToken: string };
    };
    headers.set("Authorization", "Bearer " + data.token);
    headers.set("Cookie", "kacto_csrf=" + data.csrfToken);
    headers.set("X-CSRF-Token", data.csrfToken);
  }
  await authorize(
    await request("POST", "/auth/sign-up", {
      email,
      name: "Load",
      password: randomUUID() + "A1!",
    }),
  );
  await request("POST", "/auth/email-verification/send", {});
  assert(pin);
  await authorize(
    await request("POST", "/auth/email-verification/verify", { pin }),
  );
  const { account_id: accountId } = await prisma.user.findUniqueOrThrow({
    where: { email },
    select: { account_id: true },
  });
  // Observe the existing middleware counters only in this standalone exercise.
  // The worker and HTTP server share a process. Match requests by ID.
  const calls = new Map<string, number>();
  const info = logger.info;
  logger.info = (fields: unknown, message?: unknown) => {
    if (
      message !== "http operation" ||
      typeof fields !== "object" ||
      fields === null
    )
      return;
    if (
      "requestId" in fields &&
      typeof fields.requestId === "string" &&
      "sqlCalls" in fields &&
      typeof fields.sqlCalls === "number"
    )
      calls.set(fields.requestId, fields.sqlCalls);
  };
  const count = (res: Response) => {
    const id = res.headers.get("X-Request-Id");
    assert(id);
    const value = calls.get(id);
    calls.delete(id);
    assert(value !== undefined, "HTTP operation was not measured");
    return value;
  };
  return {
    accountId,
    async measure(
      method: string,
      path: string,
      body: object | undefined,
      accept: string,
      previousPort?: number,
    ) {
      headers.set("Accept", accept);
      const start = performance.now();
      const response = await request(method, path, body, previousPort);
      const payload = await response.arrayBuffer();
      const ms = performance.now() - start;
      const { data } = JSON.parse(new TextDecoder().decode(payload)) as {
        data: unknown;
      };
      return {
        data,
        ms,
        bytes: payload.byteLength,
        sql: previousPort ? null : count(response),
      };
    },
    async sample() {
      const t = Date.now();
      const read = await request(
        "GET",
        "/account-webhooks/operations?view=queue",
      );
      const readBytes = (await read.arrayBuffer()).byteLength;
      const start = Date.now();
      const write = await request("PUT", "/auth/profile", {
        name: "Sample " + randomUUID(),
      });
      const writeBytes = (await write.arrayBuffer()).byteLength;
      const end = Date.now();
      // Sample all database clients, including workers, after the timed pair.
      const [sample] = await prisma.$queryRaw<{ sessions: number }[]>`
        SELECT count(*)::int AS sessions FROM pg_stat_activity
        WHERE datname=current_database() AND backend_type='client backend'`;
      assert(sample);
      return {
        read: start - t,
        write: end - start,
        readBytes,
        writeBytes,
        readSql: count(read),
        writeSql: count(write),
        rssMiB: Math.round(process.memoryUsage.rss() / 1048576),
        sessions: sample.sessions,
      };
    },
    close() {
      logger.info = info;
      server.close();
      server.closeAllConnections();
    },
  };
}
