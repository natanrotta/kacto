import { useTranslation } from "react-i18next";

import { usePipelineGroupsQuery } from "@/modules/pipeline";

export interface PipelineGroupFieldProps {
  /** None: the default group. */
  value: string | undefined;
  onChange: (groupId: string) => void;
}
export function usePipelineGroupFieldController({
  value,
  onChange,
}: PipelineGroupFieldProps) {
  const { t } = useTranslation("marketplace");
  const query = usePipelineGroupsQuery();
  return { value, onChange, t, query };
}
