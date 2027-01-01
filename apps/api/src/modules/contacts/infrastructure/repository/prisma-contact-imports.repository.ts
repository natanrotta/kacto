import { RECOVERY_BATCH } from "@shared/util/recovery";
import { admit } from "@core/database/bulk-capacity";
import { allowed } from "@core/database/bulk-permission";
import { ForbiddenError, TooManyRequestsError } from "@shared/error";
import { CONTACT_IMPORT_MAX_ROWS, ErrorCodes } from "@kacto/shared-types";
import {
  withBulkItem,
  inTransaction,
  retryDeadlock,
} from "@core/database/transaction";
import type { ContactImportCountersDTO } from "@kacto/shared-types";
import { injectable } from "tsyringe";
import type {
  ContactImportMappingDTO,
  ContactImportStatus,
} from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import {
  Prisma,
  type contact_import as PrismaContactImport,
} from "@generated/prisma/client";
import { contactImportRunning } from "@modules/contacts/application/service/contact-errors";
import { ContactImport } from "@modules/contacts/domain/entity/contact-import.entity";
import type {
  ImportLayout,
  ContactImportBatch,
  ContactImportPage,
  IContactImportsRepository,
} from "@modules/contacts/domain/repository/contact-imports-repository.interface";
import type { PagePosition } from "@shared/util/page-cursor";

/** The dashboards' channel (`pg-live-events.listener.ts`). */
const LIVE_EVENTS = "live_events";

/** Every column but the file, which only the reads that need it take. */
const COLUMNS = {
  id: true,
  confirmed_by: true,
  account_id: true,
  status: true,
  file_name: true,
  mapping: true,
  total_rows: true,
  processed_rows: true,
  created_count: true,
  updated_count: true,
  skipped_count: true,
  failed_count: true,
  error_code: true,
  error_row: true,
  started_at: true,
  completed_at: true,
  created_at: true,
} as const satisfies Prisma.contact_importSelect;

type Row = Pick<PrismaContactImport, keyof typeof COLUMNS>;

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

const toEntity = (row: Row): ContactImport =>
  new ContactImport({
    id: row.id,
    accountId: row.account_id,
    status: row.status,
    fileName: row.file_name,
    mapping: (row.mapping ?? {}) as ContactImportMappingDTO,
    totalRows: row.total_rows,
    processedRows: row.processed_rows,
    counters: {
      created: row.created_count,
      updated: row.updated_count,
      skipped: row.skipped_count,
      failed: row.failed_count,
    },
    errorCode: row.error_code,
    errorRow: row.error_row,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  });

@injectable()
export class PrismaContactImportsRepository implements IContactImportsRepository {
  async checkCapacity(accountId: string) {
    // Do not fetch the file when the lane is paused. The commit obtains a
    // fresh reservation, so no pool connection stays checked out during parsing.
    const available = await prisma.$transaction((tx) =>
      admit(tx, accountId, null),
    );
    if (!available) throw new TooManyRequestsError();
  }
  commitPrepared(
    accountId: string,
    id: string,
    write: (userId: string) => Promise<ContactImportCountersDTO>,
  ): Promise<void> {
    return retryDeadlock(() =>
      withBulkItem(async (tx) => {
        const [job] = await tx.$queryRaw<
          { confirmed_by: string | null; needs_tags: boolean }[]
        >`SELECT confirmed_by,EXISTS(SELECT FROM jsonb_each_text(mapping) WHERE value='tags') AS needs_tags FROM contact_import
        WHERE id=${id} AND account_id=${accountId} AND status='PROCESSING' AND deleted_at IS NULL
        AND processed_rows=total_rows AND total_rows BETWEEN 1 AND ${CONTACT_IMPORT_MAX_ROWS} FOR UPDATE`;
        if (!job) return;
        if (!(await admit(tx, accountId, null)))
          throw new TooManyRequestsError();
        if (
          !job.confirmed_by ||
          !(await allowed(tx, {
            requires_tags: job.needs_tags,
            user_id: job.confirmed_by,
            account_id: accountId,
            agent_id: null,
            token_id: null,
            kind: "contact",
            action: "import",
          }))
        ) {
          await this.finish(accountId, id, {
            status: "FAILED",
            errorCode: ErrorCodes.FORBIDDEN,
          });
          return;
        }
        const counters = await write(job.confirmed_by);
        await this.changeAndTell(accountId, id, (db) =>
          db.contact_import.updateMany({
            where: {
              id,
              account_id: accountId,
              status: "PROCESSING",
              deleted_at: null,
            },
            data: {
              status: "COMPLETED",
              file: null,
              batch_map: Prisma.DbNull,
              completed_at: new Date(),
              created_count: counters.created,
              updated_count: counters.updated,
              skipped_count: counters.skipped,
              failed_count: counters.failed,
            },
          }),
        );
      }),
    );
  }

  async create(data: {
    accountId: string;
    userId: string;
    fileName: string;
    file: Uint8Array;
    layout?: ImportLayout;
    totalRows: number;
  }): Promise<ContactImport> {
    try {
      const row = await prisma.contact_import.create({
        data: {
          account_id: data.accountId,
          confirmed_by: data.userId,
          file_name: data.fileName,
          file: Buffer.from(data.file),
          batch_map: data.layout,
          total_rows: data.totalRows,
        },
        select: COLUMNS,
      });
      return toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findById(
    accountId: string,
    id: string,
    owner?: string,
  ): Promise<ContactImport | null> {
    try {
      const row = await prisma.contact_import.findFirst({
        where: {
          confirmed_by: owner,
          id,
          account_id: accountId,
          deleted_at: null,
        },
        select: COLUMNS,
      });
      return row ? toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async layout(accountId: string, id: string) {
    const row = await prisma.contact_import
      .findFirst({
        where: { account_id: accountId, id, deleted_at: null },
        select: { batch_map: true },
      })
      .catch((e: unknown) => {
        throw mapPrismaError(e);
      });
    return (row?.batch_map as ImportLayout | null) ?? null;
  }
  async findFile(
    accountId: string,
    id: string,
    range?: { start: number; end: number },
  ): Promise<Uint8Array | null> {
    try {
      if (range) {
        const [row] = await prisma.$queryRaw<{ bytes: Uint8Array | null }[]>`
          SELECT substring(file FROM ${range.start + 1}::int FOR ${range.end - range.start}::int) AS bytes
          FROM contact_import WHERE account_id=${accountId} AND id=${id} AND deleted_at IS NULL
        `;
        return row?.bytes ?? null;
      }
      const row = await prisma.contact_import.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
        select: { file: true },
      });
      return row?.file ?? null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findProcessing(
    accountId: string,
    owner?: string,
  ): Promise<ContactImport | null> {
    try {
      const row = await prisma.contact_import.findFirst({
        where: {
          confirmed_by: owner,
          account_id: accountId,
          status: "PROCESSING",
          deleted_at: null,
        },
        select: COLUMNS,
      });
      return row ? toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async page(
    accountId: string,
    {
      after,
      limit,
      owner,
    }: { after?: PagePosition; limit: number; owner?: string },
  ): Promise<ContactImportPage> {
    try {
      const rows = await prisma.contact_import.findMany({
        where: {
          confirmed_by: owner,
          account_id: accountId,
          deleted_at: null,
          status: { not: "PENDING" },
          ...(after
            ? {
                OR: [
                  { created_at: { lt: after.at } },
                  { created_at: after.at, id: { lt: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: limit + 1,
        select: COLUMNS,
      });
      const shown = rows.slice(0, limit);
      const last = shown.at(-1);
      return {
        imports: shown.map(toEntity),
        next:
          rows.length > limit && last
            ? { at: last.created_at, id: last.id }
            : null,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async discardPending(accountId: string, owner?: string): Promise<void> {
    try {
      await prisma.contact_import.updateMany({
        where: {
          confirmed_by: owner,
          account_id: accountId,
          status: "PENDING",
          deleted_at: null,
        },
        data: { deleted_at: new Date(), file: null, batch_map: Prisma.DbNull },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async start(
    accountId: string,
    id: string,
    mapping: ContactImportMappingDTO,
    userId: string,
  ): Promise<ContactImport | null> {
    if (
      !(await allowed(prisma, {
        kind: "contact",
        action: "import",
        user_id: userId,
        account_id: accountId,
        agent_id: null,
        token_id: null,
        requires_tags: Object.values(mapping).includes("tags"),
      }))
    )
      throw new ForbiddenError();
    try {
      return await this.changeAndTell(accountId, id, (db) =>
        db.contact_import.updateMany({
          where: {
            confirmed_by: userId,
            id,
            account_id: accountId,
            status: "PENDING",
            deleted_at: null,
          },
          data: {
            status: "PROCESSING",
            mapping,
            confirmed_by: userId,
            started_at: new Date(),
          },
        }),
      );
    } catch (error) {
      // The partial unique index: another import of the account runs.
      if (isUniqueViolation(error)) throw contactImportRunning();
      throw mapPrismaError(error);
    }
  }

  async recordBatch(
    accountId: string,
    id: string,
    { from, rows, counters }: ContactImportBatch,
  ): Promise<ContactImport | null> {
    try {
      return await this.changeAndTell(accountId, id, (db) =>
        db.contact_import.updateMany({
          where: {
            id,
            account_id: accountId,
            status: "PROCESSING",
            processed_rows: from,
            deleted_at: null,
          },
          data: {
            processed_rows: from + rows,
            created_count: { increment: counters.created },
            updated_count: { increment: counters.updated },
            skipped_count: { increment: counters.skipped },
            failed_count: { increment: counters.failed },
          },
        }),
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async finish(
    accountId: string,
    id: string,
    end:
      | { status: "COMPLETED" | "CANCELED" }
      | { status: "FAILED"; errorCode: string; errorRow?: number },
    owner?: string,
  ): Promise<ContactImport | null> {
    try {
      return await this.changeAndTell(accountId, id, (db) =>
        db.contact_import.updateMany({
          where: {
            confirmed_by: owner,
            id,
            account_id: accountId,
            status: "PROCESSING",
            deleted_at: null,
          },
          data: {
            status: end.status as ContactImportStatus,
            retry_at: null,
            ...(end.status === "FAILED" &&
            end.errorCode === ErrorCodes.INTERNAL_ERROR
              ? { dead_at: new Date() }
              : {}),
            error_row: end.status === "FAILED" ? (end.errorRow ?? null) : null,
            error_code: end.status === "FAILED" ? end.errorCode : null,
            completed_at: new Date(),
            file: null,
            batch_map: Prisma.DbNull,
          },
        }),
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async remove(
    accountId: string,
    id: string,
    owner?: string,
  ): Promise<boolean> {
    try {
      const { count } = await prisma.contact_import.updateMany({
        where: {
          confirmed_by: owner,
          id,
          account_id: accountId,
          status: { not: "PROCESSING" },
          deleted_at: null,
        },
        data: { deleted_at: new Date(), file: null, batch_map: Prisma.DbNull },
      });
      return count > 0;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async discardStalePendingInternal(before: Date): Promise<number> {
    try {
      const { count } = await prisma.contact_import.updateMany({
        where: {
          status: "PENDING",
          deleted_at: null,
          created_at: { lt: before },
        },
        data: { deleted_at: new Date(), file: null, batch_map: Prisma.DbNull },
      });
      return count;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async retry(
    accountId: string,
    id: string,
    attempt: number,
    retryAt: Date,
  ): Promise<boolean> {
    const { count } = await prisma.contact_import.updateMany({
      where: {
        id,
        account_id: accountId,
        status: "PROCESSING",
        deleted_at: null,
        attempts: attempt,
      },
      data: { attempts: { increment: 1 }, retry_at: retryAt },
    });
    return count === 1;
  }
  async processingInternal(
    after?: string,
  ): Promise<
    Array<{ accountId: string; id: string; failures?: number; retryAt?: Date }>
  > {
    try {
      const rows = await prisma.contact_import.findMany({
        where: {
          status: "PROCESSING",
          deleted_at: null,
          ...(after && { id: { gt: after } }),
        },
        orderBy: { id: "asc" },
        take: RECOVERY_BATCH,
        select: { id: true, account_id: true, attempts: true, retry_at: true },
      });
      return rows.map((row) => ({
        accountId: row.account_id,
        id: row.id,
        failures: row.attempts,
        retryAt: row.retry_at ?? undefined,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  /** Makes the change and, when it applied, tells the account's dashboards
   *  (`{a, t, i}`) in the same transaction: the notice leaves only with the
   *  commit, and a notice that cannot be sent undoes the change instead of
   *  leaving it untold behind an error. Null when the change did not apply. */
  private changeAndTell(
    accountId: string,
    id: string,
    change: (db: Prisma.TransactionClient) => Promise<{ count: number }>,
  ): Promise<ContactImport | null> {
    return inTransaction(async (tx) => {
      const { count } = await change(tx);
      if (count === 0) return null;
      const row = await tx.contact_import.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
        select: COLUMNS,
      });
      if (!row) return null;
      const found = toEntity(row);
      const notice = JSON.stringify({
        a: accountId,
        t: "contact_import.progress",
        i: found.toProgress(),
        u: row.confirmed_by,
      });
      await tx.$executeRaw`SELECT pg_notify(${LIVE_EVENTS}, ${notice})`;
      return found;
    });
  }
}
