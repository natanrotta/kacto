import { useState } from "react";

import { useTranslation } from "react-i18next";
import type { AssigneeDTO } from "@kacto/shared-types";
import { useWebhookAssigneesQuery } from "@/modules/pipeline/application/queries/usePipelineWebhooks";
import { useSetWebhookAssigneeMutation } from "@/modules/pipeline/application/mutations/usePipelineWebhooksMutations";
import type {
  PipelineWebhook,
  WebhookAssigneeTarget,
} from "@/modules/pipeline/domain/entities/Pipeline";

import { useNotify } from "@/shared/hooks/useNotify";

export interface WebhookAssigneeFieldProps {
  webhook: PipelineWebhook;
  /** Only an ADMIN chooses; the others see who it is. */
  canChoose: boolean;
}

export const isSame = (
  one: AssigneeDTO | null,
  other: AssigneeDTO | null,
): boolean => one?.type === other?.type && one?.id === other?.id;

const targetOf = (assignee: AssigneeDTO | null): WebhookAssigneeTarget => {
  if (!assignee) return null;
  return assignee.type === "agent"
    ? { type: "agent", agentId: assignee.id }
    : { type: "user", userId: assignee.id };
};
export function useWebhookAssigneeFieldController({
  webhook,
  canChoose,
}: WebhookAssigneeFieldProps) {
  const { t } = useTranslation("pipeline");
  const { showSuccess } = useNotify();
  const [isOpen, setIsOpen] = useState(false);
  const choices = useWebhookAssigneesQuery(canChoose);
  const save = useSetWebhookAssigneeMutation(webhook.pipelineId);
  const { assignee } = webhook;

  const choose = (next: AssigneeDTO | null) => {
    setIsOpen(false);
    if (isSame(next, assignee)) return;
    save.mutate(
      { id: webhook.id, assignee: targetOf(next) },
      { onSuccess: () => showSuccess(t("webhooks.assignee.saved")) },
    );
  };
  return {
    webhook,
    canChoose,
    t,
    isOpen,
    setIsOpen,
    choices,
    save,
    assignee,
    choose,
  };
}
