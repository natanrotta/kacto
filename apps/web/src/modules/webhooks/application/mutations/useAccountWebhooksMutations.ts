import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { AccountEventType } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  AccountWebhook,
  CreateAccountWebhookInput,
  UpdateAccountWebhookInput,
} from "@/modules/webhooks/domain/entities/AccountWebhook";

/** The result carries the secret: show it once and drop it. */
export function useCreateAccountWebhookMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: CreateAccountWebhookInput) =>
      repositories.accountWebhooks.create(input),
    // The result is a secret: do not keep it in the mutation cache.
    gcTime: 0,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.accountWebhooks.list(),
      }),
    onError: (error) => handleError(error),
  });
}

export function useUpdateAccountWebhookMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdateAccountWebhookInput;
    }) => repositories.accountWebhooks.update(id, input),
    // The result can carry a secret: do not keep it in the mutation cache.
    gcTime: 0,
    onSuccess: ({ webhook }) =>
      queryClient.setQueryData<AccountWebhook[]>(
        queryKeys.accountWebhooks.list(),
        (list) =>
          list?.map((item) => (item.id === webhook.id ? webhook : item)),
      ),
    // Also on an error: it may be gone.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.accountWebhooks.list(),
      }),
    onError: (error) => handleError(error),
  });
}

export function useDeleteAccountWebhookMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.accountWebhooks.delete(id),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.accountWebhooks.list(),
      }),
    onError: (error) => handleError(error),
  });
}

/** The answer says what the receiver did; only a refusal of the API (a limit,
 *  a webhook that is gone) is an error. */
export function useTestAccountWebhookMutation() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      id,
      eventType,
    }: {
      id: string;
      eventType: AccountEventType;
    }) => repositories.accountWebhooks.test(id, eventType),
    onError: (error) => handleError(error),
  });
}

/** One of them again, or every one with no `deliveryId`. */
export function useResendFailedDeliveriesMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (deliveryId?: string) =>
      repositories.accountWebhooks.resend(id, deliveryId),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.accountWebhooks.list(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.accountWebhooks.failed(id),
        }),
      ]),
    onError: (error) => handleError(error),
  });
}
