import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNotify } from "@/shared/hooks/useNotify";
import { queryKeys } from "@/core/query/queryKeys";
import { mergeContacts } from "../../infrastructure/repositories/contactMerge";
export function useMergeContacts(onMerged: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: mergeContacts.confirm,
    retry: false,
    onSuccess: async () => {
      // Refreshing a filtered list can unmount the selection toolbar.
      onMerged();
      await Promise.all(
        [
          queryKeys.contacts.lists(),
          queryKeys.contacts.details(),
          queryKeys.pipeline.all,
          queryKeys.conversations.allChats(),
          queryKeys.tags.all,
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useRecoverMessages(id: string) {
  const client = useQueryClient();
  const { showError } = useNotify();
  return useMutation({
    mutationFn: () => mergeContacts.recover(id),
    retry: false,
    onError: (error) => showError(error),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.contacts.detail(id) }),
        client.invalidateQueries({
          queryKey: queryKeys.conversations.allChats(),
        }),
      ]);
    },
  });
}
