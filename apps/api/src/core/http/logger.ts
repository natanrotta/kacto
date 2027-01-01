import { logMetadata } from "../provider/logger/log-metadata";
import { operationContext } from "../operation-context";
import pino from "pino";
import pinoHttp from "pino-http";
import crypto from "node:crypto";
import { DEVICE_WEBHOOK_HOOKS } from "@kacto/shared-types";
import { registeredRoute } from "./registered-route";
import { env } from "../config";

// Secondary protection for explicitly logged structured data. The HTTP
// middleware itself never copies headers, parameters, query, or body.
// Headers carrying credentials/session material. Node lower-cases header keys.
const SENSITIVE_HEADERS = [
  "authorization",
  "cookie",
  "x-api-key",
  "x-csrf-token",
  "x-file-name",
  "x-hub-signature-256",
  // MillionSend's webhook (Standard Webhooks, and its svix- twin).
  "webhook-signature",
  "svix-signature",
];

// Body fields carrying secrets (auth/OAuth), identity (e-mail), or free-form
// user content (message text). Adding a new field of any of those kinds to a
// payload requires adding it here (SEC-M2). Defense in depth — the rule is
// still "never put PII in a log line" (R5), the redact list is the net.
const SENSITIVE_BODY_FIELDS = [
  "password",
  "pin",
  "credential",
  "email",
  "name",
  "utm",
  "website",
  "token",
  "onReceiveSecret",
  "onWaitingSecret",
  // The customer's URLs, every hook of a device and the account's webhooks:
  // they identify them and can carry a token.
  ...DEVICE_WEBHOOK_HOOKS,
  "url",
  "refreshToken",
  // The token endpoint of OAuth (`/oauth/token`), in the protocol's own names.
  "refresh_token",
  "code_verifier",
  "credential",
  "access_token",
  "accessToken",
  "otp",
  // What a login with Meta answers: it becomes a token.
  "code",
  "message",
  "text",
  "notes",
  "transcript",
  "transcriptChunk",
  "transcription",
  "summary",
  "fieldValues",
  "contextData",
  // Who a message goes to, and its content. `params` is where a JSON-RPC body
  // (`/api/mcp`) carries the arguments of a tool call.
  "params",
  "phone",
  "chatJid",
  "groupJid",
  "caption",
  "image",
  "audio",
  "video",
  "document",
  "fileName",
  "to",
  "variables",
  "headerMedia",
  "media",
  "query",
  "search",
  "allowedRecipients",
  // E-mail marketing: the customer's MillionSend key, the sender's addresses,
  // and a template (its HTML may be 512 KB of the customer's content).
  "apiKey",
  "fromEmail",
  "replyTo",
  "html",
  "subject",
  // The secret Kacto CRM gives MillionSend to sign its webhook.
  "signingSecret",
  "signing_secret",
  "webhookSecret",
  // AI actions: where an agent is called back (a customer URL that may carry
  // a token), the words that approve or refuse by WhatsApp, and what the
  // agent wrote for the user (a handoff's reason, a notice's body).
  "responseWebhookUrl",
  "responseWebhookSecret",
  "responseWebhookReceiverSecret",
  // How an ADMIN wants an agent to work: their own words, up to 8,000
  // characters.
  "instructions",
  "yesWord",
  "noWord",
  "reason",
  "body",
  // The JSON a pipeline webhook's owner simulates: a lead's data.
  "payload",
  // Custom fields: the answers of a contact or a deal (`values` is keyed by the
  // id of the field, `customFields` carries them on creation), and the default
  // values of a template.
  "customFields",
  "values",
  "fields",
];

// A header key with non-word chars (e.g. x-csrf-token) needs bracket notation;
// a simple key (authorization) can use dot notation.
function headerPath(prefix: string, key: string): string {
  return /^[a-z0-9_]+$/i.test(key) ? `${prefix}.${key}` : `${prefix}["${key}"]`;
}

function buildHeaderPaths(prefix: string): string[] {
  return SENSITIVE_HEADERS.map((h) => headerPath(prefix, h));
}

function buildBodyPaths(prefix: string): string[] {
  return SENSITIVE_BODY_FIELDS.map((f) => `${prefix}.${f}`);
}

export const redactPaths = [
  // pino-http built-in req/res shape
  ...buildHeaderPaths("req.headers"),
  ...buildBodyPaths("req.body"),
  "res.headers.authorization",
  'res.headers["set-cookie"]',
  // Legacy structured logs
  ...buildHeaderPaths("request.headers"),
  ...buildBodyPaths("request.body"),
];

export const loggerOptions: pino.LoggerOptions = {
  level: env.LOG_LEVEL,
  formatters: {
    log(object) {
      const safe = logMetadata(object);
      // pino-http serializes these separately. No other nested objects.
      if ("res" in object && "responseTime" in object)
        safe["res"] = object["res"];
      return safe;
    },
  },
};
export const logger = pino({
  ...loggerOptions,
  transport:
    env.NODE_ENV !== "production" ? { target: "pino-pretty" } : undefined,
});

export const createHttpLogger = (destination: pino.Logger) =>
  pinoHttp({
    logger: destination,
    wrapSerializers: false,
    genReqId: () => {
      const source = operationContext.getStore();
      return source && "requestId" in source
        ? source.requestId
        : crypto.randomUUID();
    },
    redact: { paths: redactPaths, censor: "[REDACTED]" },
    customLogLevel: (_req, res, err) => {
      if (err) return "error";
      if (res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    serializers: {
      req: (req) => ({ id: req.id, method: req.method }),
      res: (res) => ({ statusCode: res.statusCode }),
      err: () => ({ type: "RequestError" }),
    },
    customSuccessMessage: (req, res) =>
      `${req.method} ${registeredRoute(req)} → ${res.statusCode}`,
    customErrorMessage: (req, res) =>
      `${req.method} ${registeredRoute(req)} → ${res.statusCode}`,
  });
export const httpLogger = createHttpLogger(logger);
