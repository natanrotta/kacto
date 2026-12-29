import type { BulkScope } from "./repository/bulk-repository.interface";
export type BulkActor = {
  accountId: string;
  userId: string;
  active?: { role: string; features: readonly string[] };
};
export function bulkVisibility({
  accountId,
  userId,
  active,
}: BulkActor): BulkScope {
  const kinds: string[] = [];
  if (active?.features.includes("CONTACTS")) kinds.push("contact");
  if (active?.features.includes("PIPELINE")) kinds.push("deal");
  return {
    accountId,
    userId,
    kinds,
    includeUnassigned: active?.role === "ADMIN",
  };
}
