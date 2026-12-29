import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { type Scope } from "@/entities/events/ScopeField";
import { pipelineOptions } from "@/entities/pipeline/pipelineOptions";
import { usePipelineGroupsQuery } from "@/modules/pipeline";

export interface PipelinesFieldProps {
  scope: Scope;
  onScopeChange: (scope: Scope) => void;
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
}
export function usePipelinesFieldController(props: PipelinesFieldProps) {
  const { t } = useTranslation("webhooks");
  const { data: groups, isError } = usePipelineGroupsQuery();
  const options = useMemo(() => groups && pipelineOptions(groups), [groups]);
  return { props, t, groups, isError, options };
}
