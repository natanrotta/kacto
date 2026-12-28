import { useBulkProgressQuery } from "@/modules/bulk-operations/application/queries/useBulkProgress";

export function useBulkProgressController() {
  const progress = useBulkProgressQuery();
  return { progress };
}
