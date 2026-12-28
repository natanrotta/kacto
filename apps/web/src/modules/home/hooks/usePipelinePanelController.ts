import { useTranslation } from "react-i18next";
import { type HomeFilters, type HomeOverviewDTO } from "@pingo/shared-types";

import { pipelinePath } from "@/modules/pipeline";

export type Pipeline = NonNullable<HomeOverviewDTO["pipeline"]>;
export function usePipelinePanelController({
  pipeline,
  filters,
  apply,
}: {
  pipeline: Pipeline;
  filters: HomeFilters;
  apply: (filters: HomeFilters) => void;
}) {
  const { t, i18n } = useTranslation("home");
  const origins = new Map(
    pipeline.stages.map((s) => [s.pipelineId, s.pipelineName]),
  );
  const origin = filters.pipelineId ?? "";
  const stages = pipeline.stages.filter(
    (s) =>
      (!origin || s.pipelineId === origin) &&
      (!filters.stageId || filters.stageId === s.id) &&
      s.count > 0,
  );
  const byId = new Map(stages.map((s) => [s.id, s]));
  const oldest = pipeline.oldest.filter((d) => byId.has(d.stageId));
  const number = new Intl.NumberFormat(i18n.language);
  const total = (key: "warning" | "critical" | "valueCents") =>
    stages.reduce((sum, s) => sum + (s[key] ?? 0), 0);
  const warning = total("warning");
  const critical = total("critical");
  const boardId =
    origin || pipeline.stages.find((s) => s.id === filters.stageId)?.pipelineId;
  const to = pipelinePath(boardId);
  const multiple = origins.size > 1 && !origin;
  const open = pipeline.open;
  return {
    pipeline,
    filters,
    apply,
    t,
    origins,
    origin,
    stages,
    byId,
    oldest,
    number,
    total,
    warning,
    critical,
    boardId,
    to,
    multiple,
    open,
  };
}
