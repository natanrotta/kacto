// Runs only in the standalone inventory process. Exercise Express's real
// router/mount order without invoking a controller, DB, listener or provider.
import { EventEmitter } from "node:events";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

export async function verifyDashboard({
  require,
  dashboard,
  routes,
  operations,
  update,
}) {
  const { container } = require("tsyringe");
  const { PLATFORM_FEATURES } = require("@kacto/shared-types");
  const { prisma } = require("./src/core/database/prisma/prisma-client");
  const {
    requireAccountAdmin,
    requireFieldAccess,
    activeAccount,
  } = require("./src/core/http/middlewares/account-access");
  const { env } = require("./src/core/config");
  const id = "10000000-0000-4000-8000-000000000001";
  let session;
  container.registerInstance("JwtProvider", {
    verify: (userId) => ({ userId, sessionId: "test", tokenVersion: 1 }),
  });
  container.registerInstance("SessionStore", { read: async () => session });
  const {
    publicApiRoutes,
  } = require("./src/modules/public-api/infrastructure/route/public-api.routes");
  const {
    mcpRoutes,
  } = require("./src/modules/public-api/infrastructure/route/mcp.routes");
  const express = require("express");
  const application = express();
  const closed = ["WHATSAPP_QR", "INSTAGRAM", "WHATSAPP_OFFICIAL"];
  const visible = (features) => features.filter((x) => !closed.includes(x));
  // Restricted device sets are empty for the test account.
  prisma.device.findMany = async () => [];
  for (const table of ["chat", "message", "scheduled_message"])
    prisma[table].findFirst = async () => null;
  const terminal = new Map();
  for (const [op, layer] of routes) {
    if (!terminal.has(layer)) terminal.set(layer, new Set());
    terminal.get(layer).add(op);
  }
  for (const [layer, ops] of terminal) {
    // Exercise route-local guards too. Skip parsing, external adapters and
    // controllers. The router and its mounted permission layers stay intact.
    const handlers = layer.route.stack.map((item) => item.handle);
    // The waitlist has a public IP budget and a strict DTO. Run both
    // middlewares, stopping before the write to the database.
    const guards = [...ops].some((op) => op.access === "siteWaitlist")
      ? handlers.slice(0, -1)
      : handlers.filter(
          (handle) =>
            [activeAccount, requireAccountAdmin, requireFieldAccess].includes(
              handle,
            ) ||
            [
              "sessionGuard",
              "verificationGuard",
              "featureGuard",
              "supportGuard",
            ].includes(handle.name),
        );
    layer.handle = (req, res, next) => {
      let index = 0;
      const step = (error) => {
        if (error) return next(error);
        const guard = guards[index++];
        if (guard) return guard(req, res, step);
        res.finish(200, ops);
      };
      step();
    };
  }
  let sequence = 0;
  const limitedUser = "budget";
  async function request(op, variant, body = {}, ip = "192.0.2.1") {
    const member = variant === "member" || variant === "empty";
    const features =
      variant === "empty"
        ? []
        : variant === "channelsOff"
          ? visible(PLATFORM_FEATURES)
          : PLATFORM_FEATURES;
    session =
      variant === "expired"
        ? null
        : {
            language: "pt-BR",
            active:
              variant === "removed"
                ? null
                : {
                    id: "A",
                    role: member ? "USER" : "ADMIN",
                    features,
                  },
          };
    const [router, prefix] =
      op.access === "apiToken"
        ? [publicApiRoutes, "/api/v1"]
        : op.access === "mcp"
          ? [mcpRoutes, "/api/mcp"]
          : [dashboard, "/api"];
    const path =
      op.template.slice(prefix.length).replace(/:[A-Za-z0-9_]+/g, id) || "/";
    const token = variant === "limited" ? limitedUser : "sample-" + ++sequence;
    const headers =
      op.access === "siteWaitlist"
        ? {}
        : { "x-account-id": variant === "other" ? "B" : "A" };
    if (variant !== "anonymous") headers.authorization = "Bearer " + token;
    const req = {
      app: application,
      url: path,
      originalUrl: path,
      body,
      ip,
      headers,
      method: op.method === "ALL" ? "POST" : op.method,
      get: (key) => headers[key.toLowerCase()],
      get path() {
        return this.url.split("?")[0];
      },
    };
    const res = new EventEmitter();
    const status = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Router stalled at " + path)),
        2000,
      );
      const finish = (code, ops) => {
        clearTimeout(timer);
        if (ops && !ops.has(op))
          return reject(new Error("Shadowed operation " + op.template));
        resolve(code);
      };
      Object.assign(res, {
        finish,
        setHeader() {},
        getHeader() {},
        status(code) {
          this.statusCode = code;
          return this;
        },
        json() {
          finish(this.statusCode);
        },
      });
      router.handle(req, res, (error) => {
        if (error?.statusCode) return finish(error.statusCode);
        clearTimeout(timer);
        reject(error ?? new Error("Unmatched " + path));
      });
    });
    return status;
  }
  const waitlist = operations.filter((op) => op.access === "siteWaitlist");
  assert.deepEqual(
    waitlist.map((op) => op.method + " " + op.template),
    ["POST /api/public/site-leads"],
  );
  const [lead] = waitlist;
  const input = {
    name: "Test User",
    email: "waitlist@example.com",
    phone: "+5548999999999",
    source: "hero",
  };
  assert.equal(await request(lead, "anonymous", input), 200);
  assert.equal(
    await request(lead, "anonymous", { ...input, accountId: id }),
    422,
  );
  assert.equal(await request(lead, "anonymous", input), 429);
  assert.equal(await request(lead, "anonymous", input, "192.0.2.2"), 200);
  console.log(
    "Public waitlist accepts anonymous leads, rejects extra fields and limits by IP",
  );
  const listed = operations.filter((op) => op.access === "account");
  assert.ok(listed.length);
  // Prime the same rate-limit store as the dashboard, with no external Redis.
  for (let i = 0; i < env.RATE_LIMIT_USER_MAX; i++)
    await request(listed[0], "limited");
  const matrix = {};
  for (const op of listed) {
    const key = op.method + " " + op.template;
    assert.equal(op.userRateLimit, true, key);
    for (const [variant, expected] of Object.entries({
      anonymous: 401,
      expired: 401,
      removed: 403,
      other: 403,
      limited: 429,
      admin: 200,
    })) {
      assert.equal(await request(op, variant), expected, key + " " + variant);
    }
    const allowed = [];
    for (const variant of ["member", "empty", "channelsOff"]) {
      const code = await request(op, variant);
      assert.ok([200, 403].includes(code), key + " " + variant + " " + code);
      if (code === 200) allowed.push(variant);
    }
    (matrix[allowed.join(",") || "adminWithChannels"] ??= []).push(key);
  }
  const secured = operations.filter((op) =>
    [
      "apiToken",
      "mcp",
      "session",
      "invitation",
      "platform",
      "emailVerification",
      "support",
    ].includes(op.access),
  );
  for (const op of secured) {
    assert.equal(
      await request(op, "anonymous"),
      401,
      op.method + " " + op.template,
    );
  }
  console.log(
    secured.length +
      " alternative authenticated routes reject missing credentials",
  );
  const stable = Object.fromEntries(
    Object.keys(matrix)
      .sort()
      .map((key) => [key, matrix[key].sort()]),
  );
  const file = new URL("./dashboard-access.json", import.meta.url);
  if (update) writeFileSync(file, JSON.stringify(stable, null, 2) + "\n");
  else assert.deepEqual(stable, JSON.parse(readFileSync(file, "utf8")));
  console.log(listed.length + " dashboard operations, 9 scenarios each");
}
