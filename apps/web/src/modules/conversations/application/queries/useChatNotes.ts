import { useMemo } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { usePageReturn } from "@/shared/hooks/usePageReturn";

export function useChatNotes(chatId: string) {
  const client = useQueryClient();
  const queryKey = queryKeys.conversations.notes(chatId);
  const query = useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      repositories.conversations.listNotes(chatId, pageParam, signal),
    getNextPageParam: (page) => page.meta.nextCursor,
  });
  const refresh = () => void client.invalidateQueries({ queryKey });
  useLiveEvents({
    onEvent: (event) => {
      if (event.chatId === chatId && event.type === "chat.notes_updated")
        refresh();
    },
    onResync: refresh,
  });
  usePageReturn(refresh);
  const notes = useMemo(
    () =>
      [
        ...new Map(
          query.data?.pages
            .flatMap((page) => page.items)
            .map((note) => [note.id, note]),
        ).values(),
      ].reverse(),
    [query.data],
  );
  return { notes, query };
}
