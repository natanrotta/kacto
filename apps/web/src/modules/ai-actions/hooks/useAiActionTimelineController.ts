import { useTranslation } from "react-i18next";
import { formatDateTime } from "@/shared/utils/date/date";
import { isAiActionRunning } from "@pingo/shared-types";
import type { AiActionDetail } from "@/modules/ai-actions/domain/entities/AiAction";
import {
  isApprovalRequest,
  isOpenHandoff,
  isUnconfirmed,
  timelineStep,
} from "@/modules/ai-actions/utils/aiActionDisplay";

export const DOTS = {
  done: "status.success.fg",
  bad: "status.error.fg",
  now: "status.warning.fg",
} as const;

export interface AiActionTimelineProps {
  action: AiActionDetail;
}
export function useAiActionTimelineController({
  action,
}: AiActionTimelineProps) {
  const { t } = useTranslation("aiActions");
  const steps = action.events.map((event) => {
    const step = timelineStep(event, action);
    return {
      id: step.id,
      tone: step.tone as keyof typeof DOTS,
      label: t(step.phrase.key, step.phrase.params),
      at: formatDateTime(step.at),
    };
  });
  const waiting = isApprovalRequest(action)
    ? "waitingDecision"
    : isOpenHandoff(action)
      ? "waitingAssume"
      : isUnconfirmed(action)
        ? "waitingCheck"
        : isAiActionRunning(action.status)
          ? "running"
          : null;
  if (waiting) {
    steps.push({
      id: "waiting",
      tone: "now",
      label: t(`timeline.${waiting}`),
      at: action.expiresAt
        ? t("timeline.until", { date: formatDateTime(action.expiresAt) })
        : "",
    });
  }
  return { steps };
}
