import { vi } from "vitest";
import pino from "pino";
import { DEVICE_WEBHOOK_HOOKS } from "@kacto/shared-types";

vi.mock("../config", () => ({
  env: { LOG_LEVEL: "info", NODE_ENV: "test" },
}));

import { loggerOptions, createHttpLogger, redactPaths } from "./logger";
import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { pathOnly } from "./path-only";

describe("logger redact paths", () => {
  it("mirrors every sensitive path under both req.* and request.*", () => {
    // The customProps block emits the request under `request.*`; without the
    // mirror, fast-redact (exact-path) would miss them. This is the SEC-C7 leak.
    for (const path of [
      "req.headers.authorization",
      "request.headers.authorization",
      "req.headers.cookie",
      "request.headers.cookie",
      'req.headers["x-csrf-token"]',
      'request.headers["x-csrf-token"]',
      "req.body.summary",
      "request.body.summary",
      "req.body.transcription",
      "request.body.transcription",
      "req.body.fieldValues",
      "request.body.fieldValues",
      "req.body.password",
      "request.body.password",
      "req.body.access_token",
      "request.body.access_token",
      // Who a message goes to, its content, and the arguments of an MCP call.
      "request.body.name",
      "request.body.utm",
      "request.body.website",
      "request.body.phone",
      "request.body.chatJid",
      "request.body.text",
      "request.body.image",
      "request.body.query",
      "request.body.search",
      "request.body.params",
      "request.body.onReceiveSecret",
      "request.body.onWaitingSecret",
      "request.body.onWaiting",
      "request.body.onReceive",
      "request.body.onComment",
      "req.body.onComment",
      "request.body.onMention",
      "req.body.onMention",
      // MillionSend's webhook: its signature and the secret that signs it.
      'req.headers["webhook-signature"]',
      'request.headers["svix-signature"]',
      "request.body.signing_secret",
      "request.body.signingSecret",
      // How an ADMIN wants an agent to work.
      "req.body.instructions",
      "request.body.instructions",
    ]) {
      expect(redactPaths).toContain(path);
    }
  });

  it.each([...DEVICE_WEBHOOK_HOOKS, "url"])("redacts the URL of %s", (hook) => {
    expect(redactPaths).toContain(`req.body.${hook}`);
    expect(redactPaths).toContain(`request.body.${hook}`);
  });

  it("functionally redacts credentials + PHI in a customProps-shaped record", () => {
    let line = "";
    const sink = pino(
      { redact: { paths: redactPaths, censor: "[REDACTED]" } },
      { write: (s: string) => (line = s) },
    );

    sink.warn({
      request: {
        method: "POST",
        url: "/patients",
        headers: {
          authorization: "Bearer super-secret-jwt",
          cookie: "kacto_rt=abc",
        },
        body: {
          summary: "patient PHI summary",
          transcription: "clinical text",
          password: "p@ss",
        },
      },
    });

    const parsed = JSON.parse(line);
    expect(parsed.request.headers.authorization).toBe("[REDACTED]");
    expect(parsed.request.headers.cookie).toBe("[REDACTED]");
    expect(parsed.request.body.summary).toBe("[REDACTED]");
    expect(parsed.request.body.transcription).toBe("[REDACTED]");
    expect(parsed.request.body.password).toBe("[REDACTED]");
    expect(line).not.toContain("super-secret-jwt");
    expect(line).not.toContain("patient PHI summary");
    expect(line).not.toContain("clinical text");
  });
});

describe("e-mail marketing bodies", () => {
  const logRejected = (body: Record<string, unknown>) => {
    let line = "";
    const sink = pino(
      { redact: { paths: redactPaths, censor: "[REDACTED]" } },
      { write: (s: string) => (line = s) },
    );
    sink.warn({ request: { method: "PUT", url: "/x", headers: {}, body } });
    return line;
  };

  it("never logs the answers of custom fields, nor their default values", () => {
    const line = logRejected({
      customFields: { templateIds: [], values: { f1: "111.222.333-44" } },
      values: { f1: "555.666.777-88" },
      fields: [{ label: "CPF", defaultValue: "999.000.111-22" }],
    });
    expect(line).not.toMatch(/111\.222|555\.666|999\.000/);
  });

  it("never logs the MillionSend key or the sender of a refused connection", () => {
    const line = logRejected({
      apiKey: "ms_live_supersecret",
      fromName: "Cuidda",
      fromEmail: "oi@cuidda.digital",
      replyTo: "ana@cuidda.digital",
    });
    const body = JSON.parse(line).request.body;
    expect(body).toMatchObject({
      apiKey: "[REDACTED]",
      fromEmail: "[REDACTED]",
      replyTo: "[REDACTED]",
    });
    expect(line).not.toContain("ms_live_supersecret");
    expect(line).not.toContain("cuidda.digital");
  });

  it("never logs an agent's callback URL, the approval words or what the agent wrote", () => {
    for (const field of [
      "responseWebhookUrl",
      "yesWord",
      "noWord",
      "reason",
      "body",
    ]) {
      expect(redactPaths).toContain(`req.body.${field}`);
      expect(redactPaths).toContain(`request.body.${field}`);
    }
  });

  it("never logs the content of a refused template", () => {
    const line = logRejected({
      name: "Promo",
      subject: "Oi Ana",
      html: "<p>conteúdo do cliente</p>",
    });
    for (const text of ["Oi Ana", "conteúdo do cliente"]) {
      expect(line).not.toContain(text);
    }
    for (const field of ["apiKey", "fromEmail", "replyTo", "html", "subject"]) {
      expect(redactPaths).toContain(`req.body.${field}`);
      expect(redactPaths).toContain(`request.body.${field}`);
    }
  });
});

describe("pathOnly", () => {
  it("strips the query string (PHI/token) from a URL", () => {
    expect(pathOnly("/patients?search=Jo%C3%A3o+Silva")).toBe("/patients");
    expect(pathOnly("/imports/stream?access_token=secret")).toBe(
      "/imports/stream",
    );
  });

  it("returns the path unchanged when there is no query", () => {
    expect(pathOnly("/health")).toBe("/health");
  });

  it("never logs the token of an unsubscribe link", () => {
    expect(pathOnly("/api/email/unsubscribe/v1.r-1.c2lnbmF0dXJl")).toBe(
      "/api/email/unsubscribe/[REDACTED]",
    );
  });
});

describe("HTTP log isolation", () => {
  it.each([200, 422, 500])(
    "keeps only registered paths and metadata for %s",
    async (status) => {
      let logs = "";
      const sink = pino(
        { ...loggerOptions, level: "info" },
        {
          write: (line: string) => {
            logs += line;
          },
        },
      );
      const app = express();
      app.use(createHttpLogger(sink), express.json());
      app.post("/contacts/:id", (_req, res) => res.sendStatus(status));
      const server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      try {
        const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        await fetch(base + "/contacts/PRIVATE_PATH?secret=PRIVATE_QUERY", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-extra": "PRIVATE_HEADER",
          },
          body: JSON.stringify({
            name: "PRIVATE_NAME",
            contacts: [{ email: "PRIVATE_EMAIL" }],
          }),
        });
        await fetch(base + "/PRIVATE_UNKNOWN");
        expect(logs).toContain("/contacts/:id");
        expect(logs).toContain("[unmatched]");
        expect(logs).not.toContain("PRIVATE");
      } finally {
        server.close();
      }
    },
  );
});

it("preserves bounded operation and job metrics, omitting free text", () => {
  let line = "";
  const sink = pino(loggerOptions, {
    write: (s: string) => {
      line = s;
    },
  });
  const metrics = {
    surface: "dashboard",
    resource: "contacts",
    template: "/contacts/:id",
    outcome: "finished",
    status: 200,
    delayMs: 20,
    ageMs: 40,
    sqlCalls: 4,
    responseBytes: 125,
    activeAtStart: 1,
    capacity: 3,
  };
  sink.info(
    {
      ...metrics,
      headers: { custom: "private" },
      payload: "private",
      phone: 12345,
    },
    "http operation",
  );
  expect(JSON.parse(line)).toMatchObject(metrics);
  expect(line).not.toMatch(/private|phone/);
});
