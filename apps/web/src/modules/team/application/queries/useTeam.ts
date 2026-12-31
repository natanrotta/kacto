import { nextPage } from "@/core/query/pagination";
import { partialMatchKey, useInfiniteQuery } from "@tanstack/react-query";
import type { Team } from "@/modules/team/domain/team";
import { repositories } from "@/core/di/repositories";

import type { AccountSeatDTO } from "@kacto/shared-types";
import { useTeamMutation } from "../mutations/useTeamMutation";
export function useTeamInfiniteQuery(
  account: AccountSeatDTO,
  search: string,
  {
    enabled = true,
    retainRows = false,
  }: { enabled?: boolean; retainRows?: boolean } = {},
) {
  const { team } = repositories;

  const queryKey = ["team", account.id];

  const list = useInfiniteQuery({
    enabled,
    queryKey: [...queryKey, search],
    initialPageParam: null as Team["next"],
    queryFn: ({ pageParam, signal }) => team.list(pageParam, signal, search),
    placeholderData: (data, previous) =>
      retainRows && previous && partialMatchKey(previous.queryKey, queryKey)
        ? data
        : undefined,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage(
        {
          items: [...page.members, ...page.invitations],
          nextCursor: page.next,
        },
        seen,
      ),
  });
  const data = list.data && {
    invitations: list.data.pages.flatMap((page) => page.invitations),
    members: list.data.pages.flatMap((page) => page.members),
  };
  const action = useTeamMutation(account);
  return {
    data,
    list,
    action,
  };
}
