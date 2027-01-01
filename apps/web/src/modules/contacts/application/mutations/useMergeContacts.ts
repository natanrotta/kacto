import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { mergeContacts } from "../../infrastructure/repositories/contactMerge";
export function useMergeContacts() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: mergeContacts.confirm,
    retry: false,
    onSuccess: async () => {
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
