import { inject, injectable } from "tsyringe";
import {
  AGENT_COLOR_COUNT,
  type AgentReachDTO,
  DEFAULT_AGENT_POLICY,
  MAX_AGENT_NAME_LENGTH,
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
import { freeName } from "@modules/marketplace/util/free-name";
import { ForbiddenError } from "@shared/error";

/** The agents of a model: always new ones, each under a free name and with an
 *  address of its own. They are born with the queue paused: nothing wakes one
 *  before a person connects it and turns the queue on. */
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
  ): Promise<{ parts: MarketplacePartDTO[]; room?: number }> {
    if (agents.length === 0) return { parts: [] };
    const existing = await this.agents.list(accountId);
    return {
      parts: this.named(agents, existing).map(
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
    { kind, agents }: ModelContents,
    chosen: { name?: string; reach?: AgentReachDTO },
    pipelineIdOf: (key: string) => string | undefined,
  ): Promise<AppliedPart[]> {
    if (agents.length === 0) return [];
    if (userId === null)
      throw new ForbiddenError("Only a person creates an agent");
    const isModel = kind === "agents";
    const existing = await this.agents.list(accountId);
    const parts: AppliedPart[] = [];
    for (const { part, policy, instructions } of this.named(agents, existing)) {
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

  /** Each agent as a piece under a free name, and how it works apart. */
  private named(agents: MarketplaceAgent[], existing: Agent[]) {
    const taken = existing.map(({ name }) => name);
    return agents.map(({ name, policy, instructions, follows, ...inside }) => ({
      part: {
        key: agentPart(name),
        type: "agent" as const,
        label: freeName(name, taken, MAX_AGENT_NAME_LENGTH),
        ...inside,
        ...(follows && { follows: follows.map(pipelinePart) }),
        isNew: true,
      },
      policy,
      instructions,
    }));
  }
}
