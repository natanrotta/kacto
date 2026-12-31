import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { trash } from "../../infrastructure/repositories/trash";

export function useRestoreTrash() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: trash.restore,
    retry: false,
    onSettled: async () => {
      await Promise.all(
        [
          queryKeys.trash,
          queryKeys.contacts.all,
          queryKeys.pipeline.all,
          queryKeys.conversations.allChats(),
          queryKeys.tags.all,
          queryKeys.customFields.all,
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
  });
}
