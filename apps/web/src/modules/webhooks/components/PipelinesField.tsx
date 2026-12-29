import { ScopeField } from "@/entities/events/ScopeField";

import { usePipelinesFieldController } from "@/modules/webhooks/hooks/usePipelinesFieldController";
import type { PipelinesFieldProps } from "@/modules/webhooks/hooks/usePipelinesFieldController";

/** Which pipelines the events of a deal come from: all, or the chosen ones. */
export function PipelinesField(props: PipelinesFieldProps) {
  const { t, groups, isError, options } = usePipelinesFieldController(props);

  return (
    <ScopeField
      label={t("form.pipelines")}
      allLabel={t("form.scope.all")}
      selectedLabel={t("form.scope.selected")}
      options={options}
      isError={isError && !groups}
      loadError={t("form.pipelinesError")}
      deletedNotice={t("form.deletedPipeline")}
      {...props}
    />
  );
}
