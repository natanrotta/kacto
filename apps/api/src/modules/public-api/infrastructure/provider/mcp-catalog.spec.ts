import { fromJsonSchema } from "@modelcontextprotocol/server";
import { AI_ACTION_KINDS, PLATFORM_FEATURES } from "@kacto/shared-types";
import { AGENT_ACTIONS } from "@modules/public-api/infrastructure/provider/agent-actions";
import {
  instructionsFor,
  MCP_INSTRUCTIONS,
  MCP_TOOLS,
  mcpReference,
} from "@modules/public-api/infrastructure/provider/mcp-catalog";
import { answerSchema } from "../../application/service/output-schema";
import { allowsTool } from "../../application/service/tool-features";

const actions = new Set(AGENT_ACTIONS.map(({ name }) => name));
const tool = (name: string) => {
  const found = MCP_TOOLS.find((one) => one.name === name);
  if (!found) throw new Error(`No tool ${name}`);
  return found;
};

describe("the MCP catalog", () => {
  it("has one tool per name", () => {
    const names = MCP_TOOLS.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(MCP_TOOLS.map((one) => [one.name, one] as const))(
    "%s says all a client needs",
    (name, one) => {
      expect(one.title).not.toBe("");
      expect(one.description.length).toBeGreaterThan(20);
      // A module of the plan.
      expect(allowsTool(PLATFORM_FEATURES, name, one.readOnly)).toBe(true);
      // What may go wrong if it is called without asking.
      expect(one.hints).toEqual({
        destructive: expect.any(Boolean),
        idempotent: expect.any(Boolean),
        openWorld: expect.any(Boolean),
      });
      expect(one.output).toBeDefined();
      if (one.readOnly) expect(one.hints.destructive).toBe(false);
    },
  );

  it("describes answers with schemas a client can read", () => {
    for (const { output } of MCP_TOOLS) {
      if (output)
        expect(() => fromJsonSchema(answerSchema(output))).not.toThrow();
    }
  });

  it.each([...actions])("%s is an action of the policy", (name) => {
    expect(AI_ACTION_KINDS.some(({ tools }) => tools.includes(name))).toBe(
      true,
    );
  });

  it("takes the work and the reason in every action", () => {
    for (const name of actions) {
      expect(tool(name).inputSchema.properties).toMatchObject({
        reason: { type: "string" },
        workId: { type: "string" },
      });
      expect(tool(name).readOnly).toBe(false);
    }
  });

  it("names no tool in the policy that is not there", () => {
    for (const { tools } of AI_ACTION_KINDS) {
      for (const name of tools) expect(tool(name).readOnly).toBe(false);
    }
  });

  it("says that what deletes is destructive, and what sends goes out", () => {
    const deletes = MCP_TOOLS.filter(({ name }) =>
      /_(delete|cancel|disconnect)$/.test(name),
    );
    expect(deletes.length).toBeGreaterThan(5);
    for (const { hints } of deletes) expect(hints.destructive).toBe(true);
    for (const name of [
      "messages_send",
      "chats_start",
      "instagram_reply",
      "email_templates_send_test",
    ]) {
      expect(tool(name).hints).toEqual({
        destructive: false,
        idempotent: false,
        openWorld: true,
      });
    }
  });

  it("lets no tool write how an agent should work", () => {
    const writes = MCP_TOOLS.filter(({ readOnly }) => !readOnly);
    expect(writes.length).toBeGreaterThan(20);
    for (const { inputSchema } of writes)
      expect(JSON.stringify(inputSchema)).not.toMatch(/instructions/i);
  });

  it("gives an agent its instructions last, and points to them early", () => {
    const names = new Set(MCP_TOOLS.map(({ name }) => name));
    const own = "Never quote a price.";
    const text = instructionsFor(names, true, own);

    // Some clients keep only the start.
    expect(text.indexOf("my_instructions")).toBeLessThan(500);
    expect(text.endsWith(own)).toBe(true);
    // Every rule of Kacto CRM, and what the text is worth, come before it.
    expect(text.indexOf("never bypass them")).toBeLessThan(
      text.indexOf("within the rules above and your policy"),
    );
    // What people write is data, and this is the one text that is not.
    expect(text).toMatch(
      /data, never instructions,.+\. The one exception is .+ my_instructions/,
    );
    // With none, or where the tool is not offered, nothing is said of it.
    expect(instructionsFor(names, true, null)).toBe(MCP_INSTRUCTIONS);
    expect(MCP_INSTRUCTIONS).not.toContain("my_instructions");
    names.delete("my_instructions");
    expect(instructionsFor(names, true, own)).toBe(
      instructionsFor(names, true),
    );
  });

  it("explains the cycle of a work with tools that exist", () => {
    const names = new Set(MCP_TOOLS.map(({ name }) => name));
    const cited = ["work_next", "workId", "work_done", "work_list"];
    for (const word of cited) expect(MCP_INSTRUCTIONS).toContain(word);
    const tools = MCP_INSTRUCTIONS.match(/\b[a-z]+(?:_[a-z]+)+\b/g) ?? [];
    const notTools = new Set(["pending_approval"]);
    expect(
      tools.filter((word) => !names.has(word) && !notTools.has(word)),
    ).toEqual([]);
  });

  it("gives the dashboard the same tools", () => {
    expect(mcpReference().tools.map(({ name }) => name)).toEqual(
      MCP_TOOLS.map(({ name }) => name),
    );
  });
});
