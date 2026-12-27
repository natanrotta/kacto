import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  AgentWorkReportQuery,
  TeamWorkQuery,
  AgentWorkStats,
  IAgentWorksRepository,
} from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import type { WorkCapacity } from "@shared/provider/work-capacity";

const outcomes = <T extends AgentWorkStats>(stats: T) => ({
  ...stats,
  oldestOpenAt: stats.oldestOpenAt?.toISOString() ?? null,
  open: stats.waiting + stats.sending + stats.delivered,
  confirmationRate: stats.total ? stats.confirmed / stats.total : null,
});

@injectable()
export class GetAgentWorkReportUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.AgentWorksRepository)
    private readonly works: IAgentWorksRepository,
  ) {}

  team(query: TeamWorkQuery) {
    return this.capacity.run(query.accountId, "reports", async () => {
      const { total, agents } = await this.works.teamReport(query);
      return {
        from: query.from.toISOString(),
        to: query.to.toISOString(),
        scope: query.agentIds ? "selected" : "account",
        total: outcomes(total),
        agents: agents.map(outcomes),
      };
    });
  }

  execute(query: AgentWorkReportQuery) {
    return this.capacity.run(query.accountId, "reports", async () => {
      const stats = await this.works.report(query);
      return {
        ...outcomes(stats),
        from: query.from.toISOString(),
        to: query.to.toISOString(),
      };
    });
  }
}
