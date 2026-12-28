import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import type { AiNoticePreviewInput } from "@/modules/ai-actions/domain/entities/AiNotice";

/** The WhatsApp notices of the account: the notifier, the user's number, what
 *  arrives and the approval message. */
export function useAiNoticeSettingsQuery() {
  return useQuery({
    queryKey: queryKeys.aiActions.notices(),
    queryFn: ({ signal }) => repositories.aiNotices.get(signal),
  });
}

/**
 * A notice as it would arrive, for what is on the form. A new input keeps the
 * text before it on screen until its own comes; a refusal (a message that
 * cannot be sent as it is) is not asked again by itself.
 */
export function useAiNoticePreviewQuery(
  input: AiNoticePreviewInput,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.aiActions.noticePreview(input),
    queryFn: ({ signal }) => repositories.aiNotices.preview(input, signal),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
