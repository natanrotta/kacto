import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PAGE_SIZE } from "@kacto/shared-types";
import { queryKeys } from "@/core/query/queryKeys";
import { siteLeadsRepository } from "@/modules/site-leads/infrastructure/siteLeadsRepository";

export function useSiteLeads(page: number, search: string) {
  return useQuery({
    queryKey: queryKeys.siteLeads.list(page, search),
    queryFn: ({ signal }) =>
      siteLeadsRepository.search(
        { page, limit: PAGE_SIZE, ...(search && { search }) },
        signal,
      ),
    // The page on screen stays while the next one, or a new search, loads.
    placeholderData: keepPreviousData,
  });
}
