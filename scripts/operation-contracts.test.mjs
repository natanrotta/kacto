import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

test("links each mounted route and MCP contract to its declared surface", () => {
  const { http, mcp, prompts, graph } = JSON.parse(
    execFileSync(
      process.execPath,
      ["scripts/operation-inventory.mjs", "--contracts"],
      { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  assert.ok(prompts.length && mcp.length && http.length);
  for (const node of Object.values(graph)) {
    for (const child of node.calls ?? []) assert.ok(graph[child], child);
    for (const type of node.outputs ?? [])
      assert.doesNotMatch(type, /\/Users\/|\/home\//);
  }
  for (const op of [...mcp, ...prompts]) {
    assert.ok(
      op.entries.length && op.entries.every((entry) => graph[entry]),
      op.name,
    );
    assert.ok(op.accessPolicy && op.testReferences.length);
    for (const tool of op.tools ?? [])
      assert.ok(
        mcp.some((x) => x.name === tool),
        tool,
      );
  }
  for (const route of http) {
    assert.ok(
      route.metrics.template && route.metrics.surface && route.metrics.resource,
    );
    assert.ok(route.policies.access && route.policies.limits.length);
    assert.ok(route.consumers.length && route.testReferences.length);
    assert.ok(graph[route.entry], route.entry);
    assert.ok(route.handler?.source, route.method + " " + route.template);
    if (route.activeAccount) assert.ok(route.dashboardScenario, route.template);
  }
  const get = (method, template) =>
    http.find((row) => row.method === method && row.template === template);
  const waitlist = get("POST", "/api/public/site-leads");
  assert.equal(waitlist.handler.className, "SiteLeadController");
  assert.equal(waitlist.policies.access, "siteWaitlist");
  assert.deepEqual(waitlist.consumers, ["site"]);
  assert.ok(waitlist.policies.limits.includes("publicRateLimit"));
  assert.deepEqual(waitlist.schemas, ["SiteLeadDTOSchema"]);
  const devices = get("GET", "/api/devices");
  const visited = new Set();
  function visit(key) {
    if (visited.has(key)) return;
    visited.add(key);
    for (const edge of graph[key].calls ?? []) visit(edge);
  }
  visit(devices.entry);
  assert.ok(
    graph[devices.entry].outputs.some((type) => type.includes("CursorPage")),
  );
  assert.ok(
    [...visited].some(
      (key) => key.includes("prisma-devices.repository.ts") && graph[key].data,
    ),
  );
  assert.equal(devices.handler.className, "DeviceController");
  assert.equal(devices.handler.method, "list");
  assert.ok(
    devices.handler.useCases.some((entry) =>
      entry.adjacentSpec?.endsWith("list-devices.use-case.spec.ts"),
    ),
  );
  assert.ok(
    devices.possibleWebClients.some((entry) =>
      entry.source.includes("HttpDeviceRepository.ts:"),
    ),
  );
  assert.equal(
    get("POST", "/api/v1/devices/:deviceId/messages/:messageId/resend").handler
      .method,
    "resend",
  );
  assert.equal(
    get("POST", "/api/email-marketing/campaigns/:id/pause").handler.method,
    "pause",
  );
  assert.equal(
    get("POST", "/api/custom-fields/templates/:id/deals").handler.method,
    "bulk",
  );
  for (const tool of mcp) {
    assert.ok(tool.inputSchema && tool.outputSchema, tool.name);
  }
  for (const name of [
    "devices_list",
    "devices_capabilities",
    "custom_field_templates_list",
  ]) {
    const tool = mcp.find((t) => t.name === name);
    assert.ok(tool.inputSchema.properties.cursor, name);
    assert.equal(tool.inputSchema.properties.limit.maximum, 20);
    assert.ok(tool.outputSchema.properties.meta, name);
  }
});
