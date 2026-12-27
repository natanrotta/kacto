export interface PipelinePeriod {
  accountId: string;
  pipelineId: string;
  from: Date;
  to: Date;
}
export interface ConversionQuery extends Omit<PipelinePeriod, "pipelineId"> {
  pipelineId?: string | undefined;
  groupBy: "source" | "contactTag" | "dealTag";
}
export interface OutcomeCounts {
  created: number;
  won: number;
  lost: number;
  open: number;
}
export interface StageDurations {
  stageId: string;
  name: string;
  exits: number;
  won: number;
  lost: number;
  medianSeconds: number | null;
  p90Seconds: number | null;
  open: number;
  medianOpenSeconds: number | null;
  oldestOpenSeconds: number | null;
}

export interface IPipelineAnalytics {
  conversion(
    query: ConversionQuery,
    limit: number,
    after?: string,
  ): Promise<{
    total: OutcomeCounts;
    groups: (OutcomeCounts & { key: string; label: string | null })[];
  }>;
  stageTime(
    query: PipelinePeriod,
  ): Promise<{ stages: StageDurations[]; unmatchedExits: number }>;
}
