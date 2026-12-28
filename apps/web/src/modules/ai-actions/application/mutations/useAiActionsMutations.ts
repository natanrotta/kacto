import { useMutation, useQueryClient } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { AiActionDetail } from "@/modules/ai-actions/domain/entities/AiAction";
import { invalidateLists } from "@/modules/ai-actions/application/queries/useAiActions";

export type AiActionDecision =
  "approve" | "refuse" | "adjust" | "assume" | "close" | "confirm" | "retry";

/** What a person said of an action. Only an adjustment has a reason. */
type AiActionAnswer =
  | { id: string; decision: Exclude<AiActionDecision, "adjust"> }
  | { id: string; decision: "adjust"; reason: string };

/**
 * An answer to an action. The one open in the modal takes the result at once;
 * the two lists, the badge and the agents' counts are read again, also on an
 * error: someone may have answered first (`AI_ACTION_NOT_PENDING`).
 */
export function useAnswerAiActionMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (answer: AiActionAnswer) =>
      answer.decision === "adjust"
        ? repositories.aiActions.adjust(answer.id, answer.reason)
        : repositories.aiActions[answer.decision](answer.id),
    onSuccess: (detail: AiActionDetail) => {
      queryClient.setQueryData(queryKeys.aiActions.action(detail.id), detail);
    },
    onError: (error, { id }) => {
      handleError(error);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.action(id),
      });
    },
    onSettled: () => invalidateLists(queryClient),
  });
}
