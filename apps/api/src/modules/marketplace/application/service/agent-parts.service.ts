import { inject, injectable } from "tsyringe";
import {
  AGENT_COLOR_COUNT,
  type AgentReachDTO,
  DEFAULT_AGENT_POLICY,
  MAX_AGENTS_PER_ACCOUNT,
  type MarketplacePartDTO,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { CreateAgentUseCase } from "@modules/ai-actions/application/use-case/agents";
import type { Agent } from "@modules/ai-actions/domain/entity/agent.entity";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  agentPart,
  type MarketplaceAgent,
  type ModelContents,
  pipelinePart,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { matchPart } from "@modules/marketplace/util/match-part";
import { ForbiddenError } from "@shared/error";

@injectable()
export class AgentPartsService {
  constructor(
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
    @inject(CreateAgentUseCase)
    private readonly createAgent: CreateAgentUseCase,
  ) {}

  /** What `apply` would do now, each with how it works, and how many more fit
   *  in the account. */
  async plan(
    accountId: string,
    agents: MarketplaceAgent[],
    previous?: AppliedPart[],
  ): Promise<{ parts: MarketplacePartDTO[]; room?: number }> {
    if (agents.length === 0) return { parts: [] };
    const existing = await this.agents.list(accountId);
    return {
      parts: this.named(agents, existing, previous).map(
        ({ part, policy, instructions }) => ({
          ...part,
          setup: {
            policy: { ...DEFAULT_AGENT_POLICY, ...policy },
            instructions,
          },
        }),
      ),
      room: Math.max(0, MAX_AGENTS_PER_ACCOUNT - existing.length),
    };
  }

  /** `chosen` is for a model that is one agent. `pipelineIdOf` finds the ones
   *  just made by their key: an agent of a kit follows them. */
  async apply(
    { accountId, userId }: { accountId: string; userId: string | null },
    { kind, agents, previous }: ModelContents,
    chosen: { name?: string; reach?: AgentReachDTO },
    pipelineIdOf: (key: string) => string | undefined,
  ): Promise<AppliedPart[]> {
    if (agents.length === 0) return [];
    if (userId === null)
      throw new ForbiddenError("Only a person creates an agent");
    const isModel = kind === "agents";
    const existing = await this.agents.list(accountId);
    const parts: AppliedPart[] = [];
    for (const { part, policy, instructions, found } of this.named(
      agents,
      existing,
      previous,
      isModel ? chosen.name : undefined,
    )) {
      if (found) {
        parts.push({ ...part, id: found.id });
        continue;
      }
      const { agent } = await this.createAgent.execute({
        accountId,
        userId,
        name: (isModel && chosen.name) || part.label,
        color: (existing.length + parts.length) % AGENT_COLOR_COUNT,
        active: true,
        startsPaused: true,
        policy,
        responseWebhookUrl: null,
        hears: Object.fromEntries(part.hears.map((type) => [type, true])),
        reach: (isModel && part.hearsUnassigned && chosen.reach) || {
          unassigned: part.hearsUnassigned,
          pipelineIds: (part.follows ?? []).flatMap(
            (key) => pipelineIdOf(key) ?? [],
          ),
          deviceIds: [],
        },
        confirmsDone: true,
        instructions,
      });
      parts.push({
        ...part,
        label: agent.name,
        agentKey: agent.key,
        id: agent.id,
      });
    }
    return parts;
  }

  private named(
    agents: MarketplaceAgent[],
    existing: Agent[],
    previous?: AppliedPart[],
    chosen?: string,
  ) {
    return agents.map(({ name, policy, instructions, follows, ...inside }) => {
      const key = agentPart(name);
      const found = matchPart(existing, previous, "agent", key, name, chosen);
      return {
        found,
        part: {
          key,
          type: "agent" as const,
          label: found?.name ?? name,
          ...inside,
          ...(follows && { follows: follows.map(pipelinePart) }),
          isNew: !found,
        },
        policy,
        instructions,
      };
    });
  }
}
