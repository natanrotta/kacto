import type { BulkOperationDTO } from "@kacto/shared-types";
export type BulkScope = {
  accountId: string;
  userId: string;
  kinds: string[];
  includeUnassigned: boolean;
};
export interface IBulkDashboard {
  list(scope: BulkScope): Promise<BulkOperationDTO[]>;
  cancel(scope: BulkScope, id: string): Promise<BulkOperationDTO>;
  markSeen(scope: BulkScope, id: string): Promise<void>;
}
