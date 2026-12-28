import type {
  AppliedPart,
  MarketplaceApplication,
} from "../entity/marketplace-application.entity";

export interface ApplyRequest {
  accountId: string;
  /** Null when an agent asked for it: its action says who approved. */
  userId: string | null;
  modelKey: string;
  requestId: string;
}

export interface LastApplication {
  modelKey: string;
  at: Date;
  /** The name of who applied it; null when the user is gone, or an agent. */
  by: string | null;
}

export interface IMarketplaceApplicationsRepository {
  /** The last application of each model the account applied. */
  lastByModel(accountId: string): Promise<LastApplication[]>;
  /**
   * Runs `write` and records what it did in one transaction: a failure leaves
   * nothing behind, as long as every write of `write` joins the ambient
   * transaction (`bulkClient`, `inTransaction`). A `requestId` already used for this model, even one
   * still running, does not run `write` again and answers the first application.
   */
  applyOnce(
    request: ApplyRequest,
    write: () => Promise<AppliedPart[]>,
  ): Promise<MarketplaceApplication>;
}
