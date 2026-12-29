import { PAGE_SIZE } from "@pingo/shared-types";
import { useInfiniteQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** A minute: a new conversation is rare while the Sandbox is open. */
const STALE_MS = 60_000;
/** As many as the API gives in one page. */
const RECIPIENTS_LIMIT = PAGE_SIZE;

/**
 * The conversations an Instagram account can write to: it has no phone, and
 * only answers whoever wrote. The most recent ones, as the inbox lists them.
 */
export function useSandboxRecipientsQuery(deviceId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.messaging.recipients(deviceId),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.conversations.listInbox(
        {
          tab: "all",
          deviceIds: [deviceId],
          channel: null,
          search: "",
          from: null,
          to: null,
        },
        pageParam,
        signal,
        RECIPIENTS_LIMIT,
      ),
    getNextPageParam: (page) => page.nextCursor,
    staleTime: STALE_MS,
    select: ({ pages }) =>
      pages
        .flatMap((page) => page.chats)
        .map((chat) => ({
          id: chat.id,
          name: chat.name,
          username: chat.username,
        })),
  });
}
