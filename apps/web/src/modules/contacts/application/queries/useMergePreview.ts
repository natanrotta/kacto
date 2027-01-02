import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { mergeContacts } from "../../infrastructure/repositories/contactMerge";
import type { ContactPairDTO } from "@kacto/shared-types";
export const useMergePreview = (pair: ContactPairDTO, enabled: boolean) =>
  useQuery({
    queryKey: [...queryKeys.contacts.all, "merge", pair],
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
    staleTime: 0,
    queryFn: ({ signal }) => mergeContacts.preview(pair, signal),
  });
