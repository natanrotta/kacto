import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** By which ids the channels recognize a contact. Read again each time the channel section
 *  opens: a message may have brought one since. */
export function useContactIdentitiesQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.contacts.identities(id),
    queryFn: ({ signal }) => repositories.contacts.getIdentities(id, signal),
    staleTime: 0,
  });
}
