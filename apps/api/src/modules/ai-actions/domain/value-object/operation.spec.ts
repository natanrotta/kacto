import type { RoutingRule, OperationConfig } from "@pingo/shared-types";
import { decideOperation, recipients, type RoutingInput } from "./operation";
const input: RoutingInput = {
  eventId: "e",
  context: {
    event: "chat.message_received",
    source: "whatsapp",
    author: "contact",
    deviceId: "d",
  },
  previous: ["lia", "caio"],
  available: ["lia", "caio"],
};
const rule: RoutingRule = {
  agentId: "lia",
  event: "chat.message_received",
  priority: 10,
  role: "owner",
};
const config: OperationConfig = { mode: "active", revision: 1, rules: [] };
describe("exclusive routing", () => {
  it.each([
    "chat.message_received",
    "deal.stage_moved",
    "email.clicked",
  ] as const)("holds overlapping %s independently of list order", (event) => {
    const a = { ...input, context: { ...input.context, event } };
    const d = decideOperation(a, config);
    expect(d.reason).toBe("tie");
    expect(recipients(d)).toEqual([]);
    expect(
      decideOperation({ ...a, available: ["caio", "lia"] }, config),
    ).toEqual(d);
  });
  it("keeps the current assignee above unrelated priorities", () => {
    const d = decideOperation(
      { ...input, context: { ...input.context, assignedAgent: "caio" } },
      { ...config, rules: [rule] },
    );
    expect(recipients(d)).toEqual(["caio"]);
  });
  it("never competes with people", () =>
    expect(
      recipients(
        decideOperation(
          { ...input, context: { ...input.context, human: true } },
          config,
        ),
      ),
    ).toEqual([]));
  it("allows a restricted observer and a single owner", () => {
    const d = decideOperation(input, {
      ...config,
      rules: [{ ...rule, role: "observer" }],
    });
    expect(d.owner).toBe("caio");
    expect(recipients(d)).toEqual(["caio", "lia"]);
  });
  it("deduplicates rules, rejects a missing filter and disallows self wakeups", () => {
    const ctx = { ...input.context, authorAgentId: "caio" };
    const d = decideOperation(
      { ...input, context: ctx },
      {
        ...config,
        rules: [rule, rule, { ...rule, priority: 15, authorAgentId: "other" }],
      },
    );
    expect(d.owner).toBe("lia");
    expect(d.candidates).toHaveLength(1);
    expect(
      decideOperation(
        { ...input, context: ctx },
        { ...config, rules: [{ ...rule, channel: "INSTAGRAM" }] },
      ).reason,
    ).toBe("uncovered");
  });
  it("transfers only for the exact movement", () => {
    const move = {
      ...rule,
      event: "deal.stage_moved" as const,
      fromStageId: "x",
      stageId: "y",
      transferFrom: "caio",
      transferChat: true,
    };
    const context = {
      ...input.context,
      event: move.event,
      assignedAgent: "caio",
      fromStageId: "x",
      stageId: "y",
    };
    const route = (stageId: string) =>
      decideOperation(
        { ...input, context: { ...context, stageId }, previous: ["caio"] },
        { ...config, rules: [move] },
      );
    expect(route("y")).toMatchObject({
      owner: "lia",
      reason: "transfer",
      transferChat: true,
    });
    expect(route("z").owner).toBe("caio");
    const cycle = decideOperation(
      { ...input, context: { ...context, agentTrail: ["lia"] } },
      { ...config, rules: [move] },
    );
    expect(cycle.reason).toBe("loop");
    expect(recipients(cycle)).toEqual([]);
  });
});

it("does not expand a subscription through an observer rule", () => {
  const d = decideOperation(
    { ...input, previous: ["caio"] },
    { ...config, rules: [{ ...rule, role: "observer" }] },
  );
  expect(recipients(d)).toEqual(["caio"]);
});
it("limits transfer review to the tied successors", () => {
  const move = {
    ...rule,
    event: "deal.stage_moved" as const,
    stageId: "stage",
    transferFrom: "caio",
  };
  const ctx = {
    ...input.context,
    event: move.event,
    stageId: "stage",
    assignedAgent: "caio",
  };
  const d = decideOperation(
    {
      ...input,
      context: ctx,
      previous: ["caio"],
      available: ["lia", "caio", "pedro"],
    },
    {
      ...config,
      rules: [
        move,
        { ...move, agentId: "pedro" },
        { ...rule, agentId: "caio", priority: 100, event: move.event },
      ],
    },
  );
  expect(d).toMatchObject({ reason: "tie", finalists: ["lia", "pedro"] });
  expect(recipients(d)).toEqual([]);
});
