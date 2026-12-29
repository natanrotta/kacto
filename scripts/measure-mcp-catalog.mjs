// Run after building shared-types and the API. Exercise tools/list locally,
// without a listening socket, credentials, customer data or an agent lookup.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const api = new URL("../apps/api/", import.meta.url);
const require = createRequire(new URL("package.json", api));
require("reflect-metadata");
require("dotenv").config({
  path: fileURLToPath(new URL(".env.example", api)),
  quiet: true,
});
const { MCP_PROFILES, PLATFORM_FEATURES } = require("@kacto/shared-types");
const {
  createWhatsAppMcpHandler,
} = require("./dist/modules/public-api/infrastructure/provider/mcp-handler.js");
const handler = createWhatsAppMcpHandler(console);
const agent = { modeOf: () => "direct" };
const access = {
  accountId: "sample",
  tokenId: "sample",
  agentAccess: "all",
  agentIds: [],
  features: PLATFORM_FEATURES,
};
const cases = [
  ...MCP_PROFILES.map((profile) => [profile, { access, agent, profile }]),
  ["read", { access, agent: null }],
  [
    "read-qr",
    {
      access: {
        ...access,
        features: ["PUBLIC_API", "MCP", "INBOX", "DEVICES", "WHATSAPP_QR"],
      },
      agent: null,
    },
  ],
];

async function sample(identity) {
  const request = new Request("http://kacto.internal/api/mcp", {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      "mcp-protocol-version": "2025-11-25",
    },
  });
  const start = performance.now();
  const response = await handler.fetch(request, {
    parsedBody: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    authInfo: {
      token: "",
      clientId: "sample",
      scopes: [],
      extra: { identity },
    },
  });
  const body = await response.text();
  const ms = performance.now() - start;
  const event = body.split("\n").find((line) => line.startsWith("data: "));
  const { result } = JSON.parse(event ? event.slice(6) : body);
  if (!response.ok || !result?.tools?.length)
    throw new Error("Missing tool catalog");
  return { ms, bytes: Buffer.byteLength(body), tools: result.tools.length };
}

const samples = new Map(cases.map(([name]) => [name, []]));
for (let i = -10; i < 100; i++) {
  for (const [name, identity] of cases) {
    const result = await sample(identity);
    if (i >= 0) samples.get(name).push(result);
  }
}

const full = samples.get("full")[0].bytes;
console.table(
  Array.from(samples, ([profile, rows]) => {
    rows.sort((a, b) => a.ms - b.ms);
    const { bytes, tools } = rows[0];
    return {
      profile,
      tools,
      bytes,
      reductionPct: +(100 * (1 - bytes / full)).toFixed(1),
      p50ms: +rows[49].ms.toFixed(2),
      p95ms: +rows[94].ms.toFixed(2),
    };
  }),
);
