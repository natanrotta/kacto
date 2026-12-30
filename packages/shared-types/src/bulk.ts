/** Count submitted rows before validation, merging or deduplication. */
export const MAX_BULK_RECORDS = 1000;

export interface BulkResultDTO {
  succeeded: number;
  failed: { id: string; code: string }[];
}

export type BulkDealActionDTO =
  | { action: "tag" | "untag"; tagId: string }
  | { action: "move"; stageId: string }
  | ({ action: "status" } & import("./pipeline.js").UpdateDealStatusRequestDTO)
  | { action: "delete" };

/** Submit the whole dashboard selection at once. The worker owns pagination. */
export const MAX_BULK_SELECTION = MAX_BULK_RECORDS;
export type BulkAction =
  BulkDealActionDTO["action"] | "link" | "unlink" | "import";
export interface BulkOperationDTO {
  id: string;
  kind: "contact" | "deal";
  action: BulkAction;
  status:
    | "queued"
    | "running"
    | "retrying"
    | "completed"
    | "partial"
    | "failed"
    | "cancelled";
  total: number;
  prepared?: number;
  cancelledAt?: string | null;
  deadAt?: string | null;
  processed: number;
  failed: number;
  attempts: number;
  createdAt: string;
  finishedAt: string | null;
  retryAt: string | null;
  fromAgent: boolean;
}
