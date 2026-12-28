import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

import type { RecordKind } from "@/modules/custom-fields/domain/entities/CustomField";

/** The templates and answers of a contact or a deal; `null` reads nothing (a
 *  record not created yet). */
export function useRecordCustomFieldsQuery(
  kind: RecordKind,
  recordId: string | null,
  { isTyping = false, enabled = true } = {},
) {
  return useQuery({
    queryKey: queryKeys.customFields.record(kind, recordId ?? ""),
    queryFn: ({ signal }) =>
      repositories.customFields.getRecord(kind, recordId!, signal),
    enabled: enabled && recordId !== null,
    // Anyone of the team may be filling it too.
    staleTime: STALE_TIMES.volatile,
    // A field that left meanwhile would take what is typed in it, unsaid.
    refetchOnWindowFocus: !isTyping,
    refetchOnReconnect: !isTyping,
  });
}
