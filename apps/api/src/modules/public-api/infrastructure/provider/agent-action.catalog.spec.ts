import type { ApprovedActionCall } from "@modules/ai-actions/domain/provider/agent-action-catalog.interface";
import { AgentActionCatalog } from "./agent-action.catalog";

const { findMany, runApprovedAction } = vi.hoisted(() => ({
  findMany: vi.fn(),
  runApprovedAction: vi.fn(),
}));
vi.mock("@core/database/prisma/prisma-client", () => ({
  prisma: { account_feature: { findMany } },
}));
vi.mock(
  "@modules/public-api/infrastructure/provider/mcp-runtime",
  async (original) => ({
    ...((await original()) as object),
    runApprovedAction,
  }),
);

const call = {
  accountId: "a-1",
  agentId: "agent-1",
  kind: "apply_model",
  args: { tool: "marketplace_models_apply", args: { key: "tags-temperatura" } },
  origin: { actor: { type: "agent", agentId: "agent-1" }, source: "mcp" },
  requestedAt: new Date(),
} satisfies ApprovedActionCall;

const run = async (...features: string[]) => {
  findMany.mockResolvedValue(features.map((key) => ({ key })));
  runApprovedAction.mockResolvedValue({ ok: true });
  await new AgentActionCatalog().runApproved(call);
  const [actions, sent] = runApprovedAction.mock.lastCall as [
    { name: string }[],
    unknown,
  ];
  return { names: actions.map(({ name }) => name), sent };
};

describe("AgentActionCatalog", () => {
  it("runs what was approved with the modules the account has now", async () => {
    const modules = ["PUBLIC_API", "MCP", "AI_ACTIONS", "TAGS"];
    const { names, sent } = await run(...modules);
    expect(names).toContain("marketplace_models_apply");
    expect(names).not.toContain("pipelines_create");
    expect(sent).toEqual({ ...call, modules });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { account_id: "a-1", account: { deleted_at: null } },
      }),
    );
  });

  it("offers nothing of a module that was turned off meanwhile", async () => {
    const { names } = await run("PUBLIC_API", "MCP", "AI_ACTIONS");
    expect(names).not.toContain("marketplace_models_apply");
  });
});
