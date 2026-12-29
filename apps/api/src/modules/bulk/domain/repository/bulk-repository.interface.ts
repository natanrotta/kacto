import type { BulkOperationDTO } from "@pingo/shared-types";
export type BulkScope = {
  accountId: string;
  userId: string;
  kinds: string[];
  includeUnassigned: boolean;
};
export interface IBulkDashboard {
  list(scope: BulkScope): Promise<BulkOperationDTO[]>;
  markSeen(scope: BulkScope, id: string): Promise<void>;
}
