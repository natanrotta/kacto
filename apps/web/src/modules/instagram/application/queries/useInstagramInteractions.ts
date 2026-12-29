import type { InstagramInteraction } from "../../domain/entities/Instagram";
import { useEffect, useMemo, useState } from "react";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** A picture of Meta's CDN changes little; each one is a call to Meta. */
const PREVIEW_STALE_MS = 5 * 60_000;

/**
 * What can still be done about the comments and mentions of the messages on
 * screen, by interaction id. It is not polled: the conversation reads it
 * again when an event changes its messages (`useChatInteractions`).
 */
export function useInstagramInteractionsQuery(
  deviceId: string,
  ids: readonly string[],
) {
  const sorted = useMemo(() => [...new Set(ids)].sort(), [ids]);
  const query = useQuery({
    queryKey: queryKeys.instagram.interactions(deviceId, sorted),
    queryFn: ({ signal }) =>
      repositories.instagram.getInteractions(deviceId, sorted, signal),
    enabled: sorted.length > 0,
    staleTime: STALE_TIMES.volatile,
    // New messages change the ids: what was known stays on screen meanwhile.
    placeholderData: keepPreviousData,
  });
  const byId = useMemo(
    () => new Map((query.data ?? []).map((one) => [one.id, one])),
    [query.data],
  );
  return byId;
}

export type PreviewSource =
  { kind: "post"; mediaId: string } | { kind: "message"; messageId: string };

/**
 * The picture of a post (by Meta's id) or of what a message shares, as a URL
 * of this page. `isUnavailable` when Meta does not give it (a story that
 * expired, a post it does not show): the bubble says so, with no toast.
 */
export function usePostPreviewQuery(
  deviceId: string,
  source: PreviewSource | null,
) {
  const id =
    source === null
      ? ""
      : source.kind === "post"
        ? source.mediaId
        : source.messageId;
  const query = useQuery({
    queryKey: queryKeys.instagram.preview(deviceId, source?.kind ?? "post", id),
    queryFn: () =>
      source?.kind === "message"
        ? repositories.instagram.previewMessage(deviceId, id)
        : repositories.instagram.previewPost(deviceId, id),
    enabled: source !== null,
    staleTime: PREVIEW_STALE_MS,
    retry: false,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    // The API sends every file as a download; this page only shows it.
    const next = URL.createObjectURL(
      new Blob([query.data], { type: "image/jpeg" }),
    );
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [query.data]);
  return {
    url,
    isLoading: query.isLoading,
    isUnavailable: query.isError,
  };
}

/** Initial replies arrive with the visible comment. Later pages load on demand. */
export function useInteractionReplies(interaction: InstagramInteraction) {
  const cursor = interaction.repliesNextCursor ?? null;
  const more = useInfiniteQuery({
    queryKey: queryKeys.instagram.replies(
      interaction.deviceId,
      interaction.id,
      cursor,
    ),
    initialPageParam: cursor,
    queryFn: ({ pageParam, signal }) =>
      repositories.instagram.listReplies(interaction, pageParam!, signal),
    getNextPageParam: (page) => page.meta.nextCursor,
    enabled: (query) => !!cursor && !!query.state.data,
  });
  const replies = useMemo(() => {
    const byId = new Map(interaction.replies.map((reply) => [reply.id, reply]));
    for (const page of more.data?.pages ?? [])
      for (const reply of page.items) byId.set(reply.id, reply);
    return [...byId.values()];
  }, [interaction.replies, more.data]);
  return {
    replies,
    hasMore: !!cursor && (!more.data || more.hasNextPage),
    loading: more.isFetching,
    failed: more.isError,
    load: () => more.fetchNextPage(),
  };
}
