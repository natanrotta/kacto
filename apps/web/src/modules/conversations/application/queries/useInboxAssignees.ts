import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { InboxAssigneeFilter } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { nextPage } from "@/core/query/pagination";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";
import type { AssigneeLook } from "@/entities/assignees/AssigneeAvatar";
import { useUserAvatarRef } from "@/modules/auth";
import { assigneeKey } from "@/modules/conversations/hooks/useInboxFilters";

interface OwnerOption {
  value: Exclude<InboxAssigneeFilter, string>;
  name: string;
  avatar: AssigneeLook;
}

export function useInboxAssigneesQuery(
  open: boolean,
  selected?: InboxAssigneeFilter,
) {
  const { t } = useTranslation("common");
  const { t: inbox } = useTranslation("conversations");
  const avatarRef = useUserAvatarRef();
  const filter =
    selected === "user" || selected === "agent" ? { kind: selected } : {};
  const query = useInfiniteQuery({
    queryKey: queryKeys.conversations.assigneeList(filter),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.conversations.listInboxAssignees(signal, {
        ...filter,
        ...(pageParam && { cursor: pageParam }),
      }),
    getNextPageParam: (page, _pages, _last, seen) =>
      nextPage(
        { items: page.assignees, nextCursor: page.nextCursor ?? null },
        seen,
      ),
    enabled: open,
    staleTime: STALE_TIMES.volatile,
  });
  const options: OwnerOption[] = [];
  const first = query.data?.pages[0];
  if (first) {
    const userId = first.userId;
    const assignees = query.data!.pages.flatMap((page) => page.assignees);
    options.push({
      value: { userId },
      name: t("assignee.you"),
      avatar: { type: "user", avatarRef },
    });
    for (const owner of assignees) {
      if (owner.type === "user" && owner.id === userId) continue;
      options.push({
        value:
          owner.type === "user" ? { userId: owner.id } : { agentId: owner.id },
        name: owner.name,
        avatar: owner,
      });
    }
  }
  const key = assigneeKey(selected);
  const known = options.find((item) => assigneeKey(item.value) === key);
  const lookup =
    typeof selected === "object"
      ? "userId" in selected
        ? { kind: "user" as const, id: selected.userId }
        : { kind: "agent" as const, id: selected.agentId }
      : undefined;
  const pinned = useQuery({
    queryKey: queryKeys.conversations.selectedAssignee(lookup),
    queryFn: ({ signal }) =>
      repositories.conversations.listInboxAssignees(signal, lookup),
    enabled: !!lookup && !known && (!open || !!first),
    staleTime: STALE_TIMES.volatile,
  });
  const selectedName = () => {
    if (!selected) return null;
    if (selected === "none") return t("assignee.nobody");
    if (selected === "both") return inbox("filters.ownerType.assigned");
    if (typeof selected === "string")
      return inbox(`filters.ownerType.${selected}`);
    return (
      known?.name ??
      (lookup?.kind === "user" && lookup.id === pinned.data?.userId
        ? t("assignee.you")
        : pinned.data?.assignees.find(
            (item) => item.id === lookup?.id && item.type === lookup.kind,
          )?.name) ??
      t("assignee.label")
    );
  };
  return {
    options:
      selected === "user" || selected === "agent"
        ? options.filter((item) => item.avatar?.type === selected)
        : options,
    name: selectedName(),
    key,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    loadMore: () => {
      if (query.isFetching) return;
      if (query.isError && !query.isFetchNextPageError) void query.refetch();
      else void query.fetchNextPage({ cancelRefetch: false });
    },
    isLoading: query.isLoading,
    isError: query.isError,
    isFetching: query.isFetching,
  };
}
