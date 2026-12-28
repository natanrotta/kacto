import { ruleOverlaps } from "./operation";
import type { RoutingRule } from "@pingo/shared-types";
const base: RoutingRule = {
  agentId: "a",
  priority: 1,
  event: "chat.message_received",
  role: "owner",
};
const simulate = (a: Partial<RoutingRule>, b: Partial<RoutingRule>) =>
  ruleOverlaps(
    {
      mode: "active",
      revision: 1,
      rules: [
        { ...base, ...a },
        { ...base, agentId: "b", ...b },
      ],
    },
    [{ id: "d", type: "WHATSAPP" }],
    [{ id: "s", pipelineId: "p" }],
  );
it("intersects actual devices, stages and campaigns and excludes observers", () => {
  expect(simulate({ deviceId: "d" }, { channel: "INSTAGRAM" })).toEqual([]);
  expect(
    simulate({ deviceId: "d" }, { channel: "WHATSAPP" })[0]?.winner,
  ).toBeNull();
  expect(
    simulate(
      { event: "deal.stage_moved", stageId: "s" },
      { event: "deal.stage_moved", pipelineId: "other" },
    ),
  ).toEqual([]);
  expect(
    simulate(
      { event: "email.clicked", campaignId: "c" },
      { event: "email.clicked", campaignId: "d" },
    ),
  ).toEqual([]);
  expect(simulate({}, { role: "observer" })).toEqual([]);
  expect(simulate({}, { priority: 3 })[0]?.winner).toBe("b");
});
