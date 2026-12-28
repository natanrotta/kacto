import { useState } from "react";
import { retryDeadline } from "@/core/errors/AppError";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useTagsInfiniteQuery } from "@/modules/contacts/application/queries/useTags";
import { useCampaignOptionsInfiniteQuery } from "@/modules/contacts/application/queries/useCampaignOptions";

/** The settled search is part of the query key. Don't show the previous search or advance it. */
export function useFilterOptions(kind: "tags" | "campaigns", remote: boolean) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const term = search.trim().slice(0, 200);
  const settled = useDebounce(term, 300);
  const active = remote && open && term === settled;
  const tags = useTagsInfiniteQuery(settled, active && kind === "tags");
  const campaigns = useCampaignOptionsInfiniteQuery(
    settled,
    active && kind === "campaigns",
  );
  const query = kind === "tags" ? tags : campaigns;
  const waiting =
    remote && open && (!active || query.isPending || query.isPlaceholderData);
  const more =
    remote && open && (waiting || query.hasNextPage || query.isError)
      ? {
          isLoading: waiting || query.isFetching,
          failed: query.isError,
          retryAt: retryDeadline(query),
          onLoadMore: () => {
            if (!active || query.isFetching) return;
            if (query.isError && !query.isFetchNextPageError)
              void query.refetch();
            else if (query.hasNextPage)
              void query.fetchNextPage({ cancelRefetch: false });
          },
        }
      : undefined;
  return {
    search,
    setSearch,
    waiting,
    more,
    onOpenChange: ({ open }: { open: boolean }) => {
      setOpen(open);
      if (!open) setSearch("");
    },
    tags: waiting ? [] : (tags.data?.pages.flatMap((p) => p.tags) ?? []),
    campaigns: waiting
      ? []
      : (campaigns.data?.pages.flatMap((p) => p.items) ?? []),
  };
}
