import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ErrorCodes } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";
import { withOneRetry } from "@/modules/official";
import type {
  InstagramInteraction,
  ReplyKind,
} from "@/modules/instagram/domain/entities/Instagram";

/** Writes what the API answered into every read that has it. */
function useWriteInteraction() {
  const queryClient = useQueryClient();
  return (updated: InstagramInteraction) => {
    if (updated.repliesNextCursor) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.instagram.replies(
          updated.deviceId,
          updated.id,
          updated.repliesNextCursor,
        ),
      });
    }
    queryClient.setQueriesData<InstagramInteraction[]>(
      { queryKey: queryKeys.instagram.allInteractions() },
      (data) =>
        data?.some(({ id }) => id === updated.id)
          ? data.map((one) => (one.id === updated.id ? updated : one))
          : data,
    );
  };
}

export interface ReplyArgs {
  interaction: Pick<InstagramInteraction, "id" | "deviceId">;
  kind: ReplyKind;
  text: string;
  /** The same one when the person tries the same answer again. */
  idempotencyKey: string;
}

/** An answer in public, or in private to the person. A try with no answer is
 *  repeated once with the same key, so it is never posted twice. */
export function useReplyInteractionMutation() {
  const queryClient = useQueryClient();
  const write = useWriteInteraction();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ interaction, kind, text, idempotencyKey }: ReplyArgs) =>
      withOneRetry(() =>
        repositories.instagram.reply(
          interaction,
          { kind, text },
          idempotencyKey,
        ),
      ),
    onSuccess: write,
    onError: (error) => {
      handleError(error);
      // What can still be done about it changed: ask again.
      if (
        error instanceof AppError &&
        error.code === ErrorCodes.INSTAGRAM_REPLY_UNAVAILABLE
      ) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.instagram.allInteractions(),
        });
      }
    },
  });
}
