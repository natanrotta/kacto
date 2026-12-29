import { useTranslation } from "react-i18next";

import { useOperationQuery } from "@/modules/ai-actions/application/queries/useOperation";

import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";

export function useRoutingEditorController({ agent }: { agent?: Agent }) {
  const { data, isError } = useOperationQuery();
  const { t } = useTranslation("aiActions");
  return { agent, data, isError, t };
}
