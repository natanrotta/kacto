import { randomUUID } from "node:crypto";
import {
  type AppliedPart,
  MarketplaceApplication,
} from "@modules/marketplace/domain/entity/marketplace-application.entity";
import type {
  ApplyRequest,
  IMarketplaceApplicationsRepository,
  LastApplication,
} from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";

/** In-memory applications for specs. The transaction itself is in the
 *  `*.db.spec.ts` of the Prisma one. */
export class InMemoryMarketplaceApplicationsRepository implements IMarketplaceApplicationsRepository {
  readonly rows: (ApplyRequest & { application: MarketplaceApplication })[] =
    [];
  private readonly dates: Date[] = [];

  constructor(private readonly userNames: Record<string, string> = {}) {}

  async lastByModel(accountId: string): Promise<LastApplication[]> {
    const last = new Map<string, LastApplication>();
    this.rows.forEach((row, index) => {
      if (row.accountId !== accountId) return;
      const at = this.dates[index] ?? new Date(0);
      last.set(row.modelKey, {
        modelKey: row.modelKey,
        at,
        by: this.userNames[row.userId ?? ""] ?? null,
      });
    });
    return [...last.values()];
  }

  async applyOnce(
    request: ApplyRequest,
    write: () => Promise<AppliedPart[]>,
  ): Promise<MarketplaceApplication> {
    const done = this.rows.find(
      (row) =>
        row.accountId === request.accountId &&
        row.modelKey === request.modelKey &&
        row.requestId === request.requestId,
    );
    if (done) return done.application;
    const createdAt = new Date();
    const application = new MarketplaceApplication({
      id: randomUUID(),
      modelKey: request.modelKey,
      createdAt,
      parts: await write(),
    });
    this.rows.push({ ...request, application });
    this.dates.push(createdAt);
    return application;
  }
}
