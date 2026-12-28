import type { ReactNode } from "react";

import { useTranslation } from "react-i18next";

import { useDealHistoryQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";

export interface DealHistoryTabProps {
  pipelineId: string;
  dealId: string;
  /** Where a note is written. */
  noteField: ReactNode;
}
export function useDealHistoryTabController({
  pipelineId,
  dealId,
  noteField,
}: DealHistoryTabProps) {
  const { t } = useTranslation("pipeline");
  const query = useDealHistoryQuery(pipelineId, dealId);
  return { noteField, t, query };
}
