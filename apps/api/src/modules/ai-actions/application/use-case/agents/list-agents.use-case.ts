import { agentPage } from "../../service/agent-catalog";
import type { PageQuery } from "@shared/util/created-page";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { AgentStatsService } from "@modules/ai-actions/application/service/agent-stats.service";
import type { IAgentsRepository } from "@modules/ai-actions/domain/repository/agents-repository.interface";

@injectable()
export class ListAgentsUseCase {
  constructor(
    @inject(DI_TOKENS.AgentsRepository)
    private readonly agents: IAgentsRepository,
    @inject(AgentStatsService)
    private readonly stats: AgentStatsService,
  ) {}

  async execute(
    accountId: string,
    query: PageQuery = {},
    stats?: ReturnType<AgentStatsService["forAccount"]>,
  ) {
    const [{ items, meta }, statsOf] = await Promise.all([
      agentPage(this.agents, accountId, query),
      stats ?? this.stats.forAccount(accountId),
    ]);
    return {
      items: items.map((agent) => agent.toJSON(statsOf(agent.id))),
      meta,
    };
  }

  reader(accountId: string) {
    let stats: ReturnType<AgentStatsService["forAccount"]> | undefined;
    return (query: PageQuery) =>
      this.execute(
        accountId,
        query,
        (stats ??= this.stats.forAccount(accountId)),
      );
  }
}
