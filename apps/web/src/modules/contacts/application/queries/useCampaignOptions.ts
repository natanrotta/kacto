import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { INFINITE_PAGE_SIZE } from "@pingo/shared-types";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";
import {
  filterOptions,
  type CampaignCursor,
} from "@/modules/contacts/infrastructure/filterOptions";
import { useMemo } from "react";

export function useCampaignOptionsInfiniteQuery(
  search: string,
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.contacts.campaignOptions(), "infinite", search],
    enabled,
    initialPageParam: null as CampaignCursor | null,
    queryFn: ({ signal, pageParam }) =>
      filterOptions.campaigns(
        {
          search: search || undefined,
          cursor: pageParam ?? undefined,
          limit: INFINITE_PAGE_SIZE,
        },
        signal,
      ),
    getNextPageParam: (page, _pages, _previous, seen) => nextPage(page, seen),
  });
}

/** Resolve deep links without enumerating the account. A forbidden or missing ID is discarded. */
export function useSelectedFilterIdsQuery(
  kind: "tags" | "campaigns",
  input: string[],
  enabled: boolean,
) {
  const ids = Array.from(
    new Set(input.filter((id) => /^[\w-]{1,64}$/.test(id))),
  ).sort();
  const prefix =
    kind === "tags" ? queryKeys.tags.all : queryKeys.contacts.campaignOptions();
  const active = enabled && ids.length > 0;
  const { data, isError } = useQuery({
    enabled: active,
    queryKey: [...prefix, "selected", ids],
    queryFn: async ({ signal }) => {
      const result: string[] = [];
      for (let start = 0; start < ids.length; start += 100) {
        const chunk = ids.slice(start, start + 100);
        const records =
          kind === "tags"
            ? await filterOptions.tags(chunk, signal)
            : (await filterOptions.campaigns({ ids: chunk }, signal)).items;
        result.push(...records.map((item) => item.id));
      }
      return result;
    },
  });
  return useMemo(
    () =>
      !active || isError ? new Set<string>() : data ? new Set(data) : null,
    [active, data, isError],
  );
}
