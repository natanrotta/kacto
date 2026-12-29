import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import {
  useApplyCustomFieldTemplateMutation,
  useArchiveCustomFieldTemplateMutation,
} from "@/modules/custom-fields/application/mutations/useCustomFieldTemplatesMutations";
import type { CustomFieldTemplateDetail } from "@/modules/custom-fields/domain/entities/CustomField";

import { useNotify } from "@/shared/hooks/useNotify";

export interface TemplateStatusNoticeProps {
  template: CustomFieldTemplateDetail;
  /** What the action left. */
  onChange: (template: CustomFieldTemplateDetail) => void;
}
export function useTemplateStatusNoticeController({
  template,
  onChange,
}: TemplateStatusNoticeProps) {
  const { t } = useTranslation("customFields");
  const { showSuccess } = useNotify();
  const archive = useArchiveCustomFieldTemplateMutation();
  const apply = useApplyCustomFieldTemplateMutation();
  const [isConfirming, setConfirming] = useState(false);
  const { id, isArchived, rollout, outdatedCount: count } = template;
  const wasRunning = useRef(false);
  useEffect(() => {
    // A save made meanwhile for new links only leaves them one version behind.
    if (wasRunning.current && rollout === null && count === 0)
      showSuccess(t("rollout.done"));
    wasRunning.current = rollout === "RUNNING";
  }, [rollout, count, showSuccess, t]);
  const start = () =>
    apply.mutate(id, {
      onSuccess: (next) => {
        // A few records are done before the answer.
        if (next.rollout !== "FAILED")
          showSuccess(t(next.rollout ? "rollout.started" : "rollout.done"));
        onChange(next);
      },
      onSettled: () => setConfirming(false),
    });
  return {
    onChange,
    t,
    showSuccess,
    archive,
    apply,
    isConfirming,
    setConfirming,
    id,
    isArchived,
    rollout,
    count,
    start,
  };
}
