import { randomUUID } from "node:crypto";
import { ConflictError, ErrorCodes } from "@shared/error";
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
      if (row.accountId !== accountId || !row.application.active) return;
      const at = this.dates[index] ?? new Date(0);
      last.set(row.modelKey, {
        modelKey: row.modelKey,
        at,
        by: this.userNames[row.userId ?? ""] ?? null,
      });
    });
    return [...last.values()];
  }

  async latest(
    accountId: string,
    modelKey: string,
    includeInactive = false,
  ): Promise<MarketplaceApplication | null> {
    return (
      [...this.rows]
        .reverse()
        .find(
          (row) =>
            row.accountId === accountId &&
            row.modelKey === modelKey &&
            (includeInactive || row.application.active),
        )?.application ?? null
    );
  }

  async uninstall(accountId: string, modelKey: string): Promise<void> {
    for (const row of this.rows) {
      if (row.accountId !== accountId || row.modelKey !== modelKey) continue;
      const old = row.application.toJSON();
      row.application = new MarketplaceApplication({
        ...old,
        createdAt: new Date(old.appliedAt),
        uninstalledAt: new Date(),
      });
    }
  }

  async applyOnce(
    request: ApplyRequest,
    write: (previous: AppliedPart[]) => Promise<AppliedPart[]>,
  ): Promise<MarketplaceApplication> {
    const done = this.rows.find(
      (row) =>
        row.accountId === request.accountId &&
        row.modelKey === request.modelKey &&
        row.requestId === request.requestId,
    );
    if (done) return done.application;
    const previous = await this.latest(
      request.accountId,
      request.modelKey,
      true,
    );
    if (previous?.active)
      throw new ConflictError(
        "Model already installed",
        undefined,
        ErrorCodes.MARKETPLACE_ALREADY_INSTALLED,
      );
    const createdAt = new Date();
    const application = new MarketplaceApplication({
      id: randomUUID(),
      modelKey: request.modelKey,
      createdAt,
      parts: await write(previous?.toJSON().parts ?? []),
    });
    this.rows.push({ ...request, application });
    this.dates.push(createdAt);
    return application;
  }
}
