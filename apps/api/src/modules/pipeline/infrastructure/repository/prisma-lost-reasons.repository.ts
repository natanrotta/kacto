import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { bulkClient } from "@core/database/transaction";
import type { deal_lost_reason as PrismaLostReason } from "@generated/prisma/client";
import { LostReason } from "@modules/pipeline/domain/entity/lost-reason.entity";
import type {
  FoundOrCreatedReason,
  ILostReasonsRepository,
  LostReasonPage,
  LostReasonPageQuery,
} from "@modules/pipeline/domain/repository/lost-reasons-repository.interface";
import { InternalError } from "@shared/error";
import { likeLiteral } from "@shared/util/search-terms";

@injectable()
export class PrismaLostReasonsRepository implements ILostReasonsRepository {
  private toEntity(row: PrismaLostReason): LostReason {
    return new LostReason({
      id: row.id,
      accountId: row.account_id,
      label: row.label,
    });
  }

  async list(
    accountId: string,
    { search, after, limit }: LostReasonPageQuery,
  ): Promise<LostReasonPage> {
    try {
      // `(account_id, label)` index; the order and the keyset compare with
      // the same collation, so a page never skips or repeats a row.
      const rows = await prisma.deal_lost_reason.findMany({
        where: {
          account_id: accountId,
          deleted_at: null,
          ...(search
            ? { label: { contains: likeLiteral(search), mode: "insensitive" } }
            : {}),
          ...(after
            ? {
                OR: [
                  { label: { gt: after.label } },
                  { label: after.label, id: { gt: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ label: "asc" }, { id: "asc" }],
        take: limit + 1,
      });
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return {
        reasons: page.map((row) => this.toEntity(row)),
        next:
          rows.length > limit && last
            ? { label: last.label, id: last.id }
            : null,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findById(accountId: string, id: string): Promise<LostReason | null> {
    try {
      const row = await prisma.deal_lost_reason.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findByLabels(
    accountId: string,
    labels: string[],
  ): Promise<LostReason[]> {
    if (labels.length === 0) return [];
    try {
      // The same expression as `deal_lost_reason_label_key`, on both sides:
      // JavaScript lowercases some alphabets another way.
      const rows = await bulkClient().$queryRaw<PrismaLostReason[]>`
        SELECT * FROM deal_lost_reason
        WHERE account_id = ${accountId} AND deleted_at IS NULL
          AND lower(label) IN (
            SELECT lower(wanted) FROM unnest(${labels}::text[]) AS wanted)`;
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findOrCreateByLabels(
    accountId: string,
    labels: string[],
  ): Promise<FoundOrCreatedReason[]> {
    const existing = await this.findByLabels(accountId, labels);
    const have = new Set(existing.map(({ label }) => label.toLowerCase()));
    const missing = labels.filter((label) => !have.has(label.toLowerCase()));
    if (missing.length === 0)
      return existing.map((reason) => ({ reason, created: false }));
    try {
      // Another request may make the same label meanwhile: theirs stays.
      const made = await bulkClient().deal_lost_reason.createManyAndReturn({
        data: missing.map((label) => ({ account_id: accountId, label })),
        skipDuplicates: true,
        select: { id: true },
      });
      const ours = new Set(made.map(({ id }) => id));
      const all = await this.findByLabels(accountId, labels);
      return all.map((reason) => ({ reason, created: ours.has(reason.id) }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findOrCreate(
    accountId: string,
    label: string,
  ): Promise<FoundOrCreatedReason> {
    const [found] = await this.findOrCreateByLabels(accountId, [label]);
    if (!found) throw new InternalError("Lost reason gone while it was made");
    return found;
  }
}
