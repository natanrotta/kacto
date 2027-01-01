import { inject, injectable } from "tsyringe";
import {
  ErrorCodes,
  CONTACT_IMPORT_MAX_ROWS,
  type ImportContactRowDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IContactImportsRepository } from "@modules/contacts/domain/repository/contact-imports-repository.interface";
import { toImportRow } from "@modules/contacts/util/contact-import-file";
import {
  planQueuedContacts,
  ImportContactsUseCase,
} from "../contacts/import-contacts.use-case";

/** Lines per batch: the progress moves once per batch. */
import {
  openImport,
  IMPORT_BATCH_ROWS,
} from "@modules/contacts/util/import-batches";
export { IMPORT_BATCH_ROWS };
/** A turn stops starting batches after this long and asks for the next one,
 *  well under the time the queue gives a job. */
export const IMPORT_TURN_MS = 20_000;

export interface RunContactImportInput {
  accountId: string;
  id: string;
}

class InvalidRow extends Error {
  constructor(
    code: string,
    readonly index: number,
  ) {
    super(code);
  }
}

/** A turn advances only the cursor over the immutable CSV. On resumption
 * the bounded file is read again so grouping includes earlier rows too. */
@injectable()
export class RunContactImportUseCase {
  constructor(
    @inject(DI_TOKENS.ContactImportsRepository)
    private readonly imports: IContactImportsRepository,
    @inject(ImportContactsUseCase)
    private readonly importContacts: ImportContactsUseCase,
  ) {}

  async execute(
    { accountId, id }: RunContactImportInput,
    now: () => number = Date.now,
  ): Promise<boolean> {
    const found = await this.imports.findById(accountId, id);
    if (!found?.isProcessing) return false;
    await this.imports.checkCapacity(accountId);
    const file = await openImport(this.imports, accountId, id);
    const fail = async (errorCode: string, index?: number) => {
      await this.imports.finish(accountId, id, {
        status: "FAILED",
        errorCode,
        errorRow: index === undefined ? undefined : index + 1,
      });
      return false;
    };
    const totalRows = found.toJSON().totalRows;
    if (!file || file.batches === 0 || totalRows < 1)
      return fail(ErrorCodes.CONTACT_IMPORT_EMPTY);
    if (totalRows > CONTACT_IMPORT_MAX_ROWS)
      return fail(ErrorCodes.CONTACT_IMPORT_TOO_MANY_ROWS);
    const deadline = now() + IMPORT_TURN_MS;
    const rows: ImportContactRowDTO[] = [];
    while (rows.length < totalRows) {
      const from = rows.length;
      if (from >= found.processedRows && now() >= deadline) return true;
      const batch = await file.read(from);
      if (!batch.length || from + batch.length > totalRows)
        return fail(ErrorCodes.CONTACT_IMPORT_EMPTY);
      rows.push(
        ...batch.map((cells) =>
          toImportRow(file.headers, cells, found.mapping),
        ),
      );
      if (from < found.processedRows) continue;
      const recorded = await this.imports.recordBatch(accountId, id, {
        from,
        rows: batch.length,
        counters: { created: 0, updated: 0, skipped: 0, failed: 0 },
      });
      if (!recorded) return false;
    }
    const invalid = planQueuedContacts(rows).rejected[0];
    if (invalid) return fail(invalid.code, invalid.index);
    try {
      await this.imports.commitPrepared(accountId, id, async (userId) => {
        const result = await this.importContacts.execute({
          accountId,
          rows,
          source: "IMPORT",
          origin: {
            actor: { type: "user", userId },
            source: "import",
            batchId: id,
          },
        });
        if (result.rejected[0])
          throw new InvalidRow(
            result.rejected[0].code,
            result.rejected[0].index,
          );
        return {
          created: result.created,
          updated: rows.length - result.created,
          skipped: 0,
          failed: 0,
        };
      });
    } catch (error) {
      if (error instanceof InvalidRow) return fail(error.message, error.index);
      throw error;
    }
    return false;
  }
}
