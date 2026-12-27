import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  IPipelineAnalytics,
  PipelinePeriod,
  ConversionQuery,
  OutcomeCounts,
} from "../../../domain/repository/pipeline-analytics.interface";
import type { WorkCapacity } from "@shared/provider/work-capacity";
import { cursorScope, checkCursorScope } from "@shared/util/page-cursor";
import type { IPipelinesRepository } from "../../../domain/repository/pipelines-repository.interface";
import { pipelineNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";

const rates = <T extends OutcomeCounts>(row: T) => ({
  ...row,
  conversionRate: row.created ? row.won / row.created : null,
  winRate: row.won + row.lost ? row.won / (row.won + row.lost) : null,
});

@injectable()
export class GetPipelineAnalyticsUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.PipelineAnalytics)
    private readonly analytics: IPipelineAnalytics,
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
  ) {}
  conversion({
    limit,
    cursor,
    ...query
  }: ConversionQuery & { limit: number; cursor?: string | undefined }) {
    const { accountId, from, to, pipelineId, groupBy } = query;
    const scope = cursorScope(
      "conversion",
      accountId,
      pipelineId,
      from,
      to,
      groupBy,
    );
    const after = cursor?.slice(21);
    if (cursor) checkCursorScope(scope, cursor.slice(0, 20));
    return this.capacity.run(accountId, "reports", async () => {
      const { groups, total } = await this.analytics.conversion(
        query,
        limit + 1,
        after,
      );
      // A nonempty cohort already proves the pipeline exists in this account.
      // Distinguish an empty period from an unknown or inaccessible pipeline.
      if (
        pipelineId &&
        !total.created &&
        !(await this.pipelines.findById(accountId, pipelineId))
      )
        throw pipelineNotFound();
      const items = groups.slice(0, limit);
      return {
        from: from.toISOString(),
        to: to.toISOString(),
        groupBy,
        pipelineId: pipelineId ?? null,
        total: rates(total),
        groups: items.map(rates),
        nextCursor:
          groups.length > limit ? `${scope}_${items.at(-1)!.key}` : null,
      };
    });
  }
  stageTime(query: PipelinePeriod) {
    return this.capacity.run(query.accountId, "reports", async () => {
      const result = await this.analytics.stageTime(query);
      if (!result.stages.length) throw pipelineNotFound();
      return {
        ...result,
        pipelineId: query.pipelineId,
        from: query.from.toISOString(),
        to: query.to.toISOString(),
      };
    });
  }
}
