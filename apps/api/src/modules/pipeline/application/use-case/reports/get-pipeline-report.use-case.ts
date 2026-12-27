import type { WorkCapacity } from "@shared/provider/work-capacity";
import { inject, injectable } from "tsyringe";
import type { PipelineStageKind } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAccountEventsRepository } from "@modules/activity/domain/repository/account-events-repository.interface";
import type {
  DealTotals,
  IDealsRepository,
} from "@modules/pipeline/domain/repository/deals-repository.interface";
import type { IPipelineStagesRepository } from "@modules/pipeline/domain/repository/pipeline-stages-repository.interface";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";
import { pipelineNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";

/** The most pipelines one report describes, by their position. */
export const PIPELINE_REPORT_MAX_PIPELINES = 30;
/** The most pairs of stages read from the history, the most frequent first. */
export const PIPELINE_REPORT_MAX_MOVES = 200;
/** The most lost reasons shown per pipeline, the most frequent first. */
export const PIPELINE_REPORT_MAX_REASONS = 20;

export interface PipelineReportInput {
  from: Date;
  to: Date;
  pipelineId?: string | undefined;
}

export interface PipelineReportStage extends DealTotals {
  stageId: string;
  name: string;
  kind: PipelineStageKind;
}

export interface PipelineReportMove {
  fromStageId: string;
  fromStageName: string;
  toStageId: string;
  toStageName: string;
  /** Deals that made this move in the period, each counted once. */
  deals: number;
  /** To a later stage, by the order the stages have now. */
  forward: boolean;
}

export interface PipelineReportEntry {
  pipelineId: string;
  name: string;
  /** The open deals now, per stage, in the order of the board. */
  stages: PipelineReportStage[];
  open: DealTotals;
  /** In the period. */
  created: number;
  won: DealTotals;
  lost: DealTotals;
  /** won ÷ (won + lost) of the period; null when none closed. */
  winRate: number | null;
  /** `reason` null: lost with no reason given. */
  lostReasons: ({ reason: string | null } & DealTotals)[];
  /** From the deals' history, between stages that still exist. */
  moves: PipelineReportMove[];
  lostReasonsTruncated: boolean;
}

export interface PipelineReport {
  from: string;
  to: string;
  won: DealTotals;
  lost: DealTotals;
  pipelines: PipelineReportEntry[];
  pipelineCount: number;
  movesTruncated: boolean;
  created: number;
  open: DealTotals;
  winRate: number | null;
  /** There are more pipelines than the report describes. */
  hasMore: boolean;
}

const sum = (rows: DealTotals[]): DealTotals => ({
  deals: rows.reduce((total, row) => total + row.deals, 0),
  valueCents: rows.reduce((total, row) => total + row.valueCents, 0),
});

/**
 * How each pipeline is and what happened in the period: the open deals per
 * stage (as they are now), what was created, won and lost, why it was lost,
 * and the moves between stages the history recorded. Values are in cents.
 */
@injectable()
export class GetPipelineReportUseCase {
  constructor(
    @inject(DI_TOKENS.WorkCapacity) private readonly capacity: WorkCapacity,
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
    @inject(DI_TOKENS.PipelineStagesRepository)
    private readonly stages: IPipelineStagesRepository,
    @inject(DI_TOKENS.DealsRepository)
    private readonly deals: IDealsRepository,
    @inject(DI_TOKENS.AccountEventsRepository)
    private readonly events: IAccountEventsRepository,
  ) {}

  async execute(
    accountId: string,
    input: PipelineReportInput,
  ): Promise<PipelineReport> {
    return this.capacity.run(accountId, "reports", () =>
      this.perform(accountId, input),
    );
  }

  private async perform(
    accountId: string,
    { from, to, pipelineId }: PipelineReportInput,
  ): Promise<PipelineReport> {
    const selected = pipelineId
      ? await this.pipelines.findById(accountId, pipelineId)
      : null;
    if (pipelineId && !selected) throw pipelineNotFound();
    const all = selected
      ? [selected]
      : (await this.pipelines.listSummaries(accountId)).map(
          ({ pipeline }) => pipeline,
        );
    const shown = all.slice(0, PIPELINE_REPORT_MAX_PIPELINES);

    const period = { from, to };
    const [report, stagesOf] = await Promise.all([
      this.deals.report(accountId, period, pipelineId),
      this.stages.listByPipelines(
        accountId,
        shown.map((p) => p.id),
      ),
    ]);
    // Scope before LIMIT so moves elsewhere cannot hide a selected funnel.
    const foundMoves = stagesOf.length
      ? await this.events.countStageMoves(
          accountId,
          period,
          PIPELINE_REPORT_MAX_MOVES + 1,
          stagesOf.map((s) => s.id),
        )
      : [];
    const moves = foundMoves.slice(0, PIPELINE_REPORT_MAX_MOVES);
    const entries = shown.map((pipeline): PipelineReportEntry => {
      const stages = stagesOf.filter(
        (stage) => stage.pipelineId === pipeline.id,
      );
      const positionOf = new Map(
        stages.map((stage) => [stage.id, stage.position]),
      );
      const closed = report.closed.filter(
        (row) => row.pipelineId === pipeline.id,
      );
      const won = sum(closed.filter((row) => row.status === "WON"));
      const lostRows = closed.filter((row) => row.status === "LOST");
      const lost = sum(lostRows);
      const stageRows = stages.map((stage) => ({
        stageId: stage.id,
        name: stage.name,
        kind: stage.kind,
        ...sum(
          report.open.filter(
            (row) => row.pipelineId === pipeline.id && row.stageId === stage.id,
          ),
        ),
      }));
      return {
        pipelineId: pipeline.id,
        name: pipeline.name,
        stages: stageRows,
        open: sum(stageRows),
        created:
          report.created.find((row) => row.pipelineId === pipeline.id)?.deals ??
          0,
        won,
        lost,
        winRate:
          won.deals + lost.deals > 0
            ? won.deals / (won.deals + lost.deals)
            : null,
        lostReasonsTruncated: lostRows.length > PIPELINE_REPORT_MAX_REASONS,
        lostReasons: lostRows
          .map(({ lostReason, deals, valueCents }) => ({
            reason: lostReason,
            deals,
            valueCents,
          }))
          .sort(
            (a, b) =>
              b.deals - a.deals ||
              (a.reason ?? "").localeCompare(b.reason ?? ""),
          )
          .slice(0, PIPELINE_REPORT_MAX_REASONS),
        moves: moves.flatMap((move) => {
          const before = positionOf.get(move.fromStageId);
          const after = positionOf.get(move.toStageId);
          return before === undefined || after === undefined
            ? []
            : [{ ...move, forward: after > before }];
        }),
      };
    });

    // Summary covers every matched pipeline, even when details are capped.
    const ids = new Set(all.map((p) => p.id));
    const closed = report.closed.filter((r) => ids.has(r.pipelineId));
    const won = sum(closed.filter((r) => r.status === "WON"));
    const lost = sum(closed.filter((r) => r.status === "LOST"));
    return {
      pipelineCount: all.length,
      movesTruncated: foundMoves.length > moves.length,
      created: report.created.reduce(
        (n, r) => (ids.has(r.pipelineId) ? n + r.deals : n),
        0,
      ),
      open: sum(report.open.filter((r) => ids.has(r.pipelineId))),
      winRate:
        won.deals + lost.deals ? won.deals / (won.deals + lost.deals) : null,
      from: from.toISOString(),
      to: to.toISOString(),
      won,
      lost,
      pipelines: entries,
      hasMore: all.length > shown.length,
    };
  }
}
