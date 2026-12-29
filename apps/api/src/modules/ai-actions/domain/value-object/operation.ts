import type {
  OperationConfig,
  OperationContext,
  OperationDecision,
  RoutingRule,
} from "@kacto/shared-types";
export type RoutingInput = {
  eventId: string;
  context: OperationContext;
  previous: string[];
  available: string[];
};
const filters = [
  "source",
  "author",
  "authorAgentId",
  "channel",
  "deviceId",
  "pipelineId",
  "stageId",
  "fromStageId",
  "campaignId",
  "webhookId",
] as const;
export function matches(rule: RoutingRule, ctx: OperationContext) {
  return (
    rule.event === ctx.event &&
    filters.every((key) => !rule[key] || rule[key] === ctx[key]) &&
    (!rule.transferFrom || rule.transferFrom === ctx.assignedAgent)
  );
}
// One executable owner per resource. Priority never displaces an existing owner.
export function decideOperation(
  { eventId, context: c, previous, available }: RoutingInput,
  config: OperationConfig,
): OperationDecision {
  const candidates: OperationDecision["candidates"] = [];
  const result = (
    reason: OperationDecision["reason"],
    owner: string | null = null,
    transferChat = false,
  ): OperationDecision => ({
    eventId,
    context: c,
    previous,
    candidates,
    reason,
    owner,
    ...(transferChat && { transferChat }),
  });
  if (c.human) return result("human");
  const transfers = new Set<string>();
  for (const agentId of [...new Set(available)].sort()) {
    if (c.authorAgentId === agentId) continue;
    const rules = config.rules
      .map((r, i) => ({ ...r, index: i }))
      .filter((r) => r.agentId === agentId && r.event === c.event);
    if (!rules.length) {
      if (previous.includes(agentId))
        candidates.push({ agentId, role: "owner", priority: 0, rule: null });
      continue;
    }
    const eligible = rules.filter(
      (r) => matches(r, c) && (previous.includes(agentId) || r.transferFrom),
    );
    if (!eligible.length) continue;
    const highest = Math.max(...eligible.map((r) => r.priority));
    const winners = eligible.filter((r) => r.priority === highest);
    const rule = winners[0]!;
    if (
      winners.some(
        (r) =>
          r.role !== rule.role ||
          !!r.transferFrom !== !!rule.transferFrom ||
          !!r.transferChat !== !!rule.transferChat,
      )
    )
      return result("ambiguous");
    if (rule.transferFrom) transfers.add(agentId);
    candidates.push({
      agentId,
      role: rule.role,
      priority: highest,
      rule: rule.index,
    });
  }
  const owners = candidates.filter(
    (x) => x.role === "owner" && (!transfers.size || transfers.has(x.agentId)),
  );
  if (!transfers.size && c.assignedAgent) {
    return owners.some((x) => x.agentId === c.assignedAgent)
      ? result("current", c.assignedAgent)
      : result("unavailable");
  }
  if (!owners.length)
    return result(
      c.event === "chat.message_received" || c.event === "lead.received"
        ? "uncovered"
        : "informational",
    );
  const best = owners.filter(
    (x) => x.priority === Math.max(...owners.map((o) => o.priority)),
  );
  if (transfers.size && best.some((x) => c.agentTrail?.includes(x.agentId)))
    return result("loop");
  if (best.length !== 1)
    return { ...result("tie"), finalists: best.map((x) => x.agentId) };
  const chosen = best[0]!;
  return result(
    transfers.size ? "transfer" : owners.length === 1 ? "single" : "priority",
    chosen.agentId,
    chosen.rule !== null && config.rules[chosen.rule]?.transferChat,
  );
}
export function recipients(d: OperationDecision) {
  if (["changed", "human", "ambiguous", "loop"].includes(d.reason)) return [];
  return d.candidates
    .filter((c) => c.agentId === d.owner || c.role !== "owner")
    .map((c) => c.agentId);
}

// Static overlap of two rule scopes. Different priorities still intersect,
// but can be resolved for a free subject. The trace replay is authoritative
// for assignments, human ownership and the complete set of candidates.
export function ruleOverlaps(
  config: OperationConfig,
  devices: { id: string; type: string }[],
  stages: { id: string; pipelineId: string }[],
) {
  const overlaps: NonNullable<
    import("@kacto/shared-types").OperationPreview["overlaps"]
  > = [];
  const owners = config.rules.filter((r) => r.role === "owner");
  for (const [i, a] of owners.entries())
    for (const b of owners.slice(0, i)) {
      if (a.agentId === b.agentId || a.event !== b.event) continue;
      const keys = [...filters, "transferFrom"] as const;
      if (keys.some((k) => a[k] && b[k] && a[k] !== b[k])) continue;
      const scope = Object.fromEntries(
        keys.flatMap((k) => (a[k] || b[k] ? [[k, a[k] ?? b[k]]] : [])),
      ) as Partial<RoutingRule>;
      const device = devices.find((d) => d.id === scope.deviceId);
      if (device && scope.channel && scope.channel !== device.type) continue;
      const pipelines = new Set(
        [
          scope.pipelineId,
          ...stages
            .filter((s) => s.id === scope.stageId || s.id === scope.fromStageId)
            .map((s) => s.pipelineId),
        ].filter(Boolean),
      );
      if (pipelines.size > 1) continue;
      if (scope.authorAgentId && scope.author && scope.author !== "agent")
        continue;
      const winner =
        !!a.transferFrom !== !!b.transferFrom
          ? a.transferFrom
            ? a.agentId
            : b.agentId
          : a.priority === b.priority
            ? null
            : a.priority > b.priority
              ? a.agentId
              : b.agentId;
      overlaps.push({
        event: a.event,
        a: a.agentId,
        b: b.agentId,
        winner,
        filters: scope,
      });
    }
  return overlaps;
}
