import { indexImport } from "@modules/contacts/util/import-batches";
import { inject, injectable } from "tsyringe";
import {
  CONTACT_IMPORT_MAX_ROWS,
  type ContactImportPreviewDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import {
  contactImportEmpty,
  contactImportRunning,
  contactImportTooManyRows,
} from "@modules/contacts/application/service/contact-errors";
import type { IContactImportsRepository } from "@modules/contacts/domain/repository/contact-imports-repository.interface";
import { guessContactImportMapping } from "@modules/contacts/util/contact-import-file";

/** The lines shown to map the columns. */
export const PREVIEW_ROWS = 5;
/** The longest a file name is kept. */
const MAX_FILE_NAME = 200;

export interface CreateContactImportInput {
  userId: string;
  accountId: string;
  fileName: string;
  file: Uint8Array;
}

/**
 * Keeps an uploaded CSV as an import waiting to start, and reads what the
 * screen needs to map its columns: their names, the first lines and a guess
 * of each. A file with no lines, or more than the limit, is refused; so is
 * one while another import runs. An earlier one uploaded and never started
 * is dropped.
 */
@injectable()
export class CreateContactImportUseCase {
  constructor(
    @inject(DI_TOKENS.ContactImportsRepository)
    private readonly imports: IContactImportsRepository,
  ) {}

  async execute({
    accountId,
    userId,
    fileName,
    file,
  }: CreateContactImportInput): Promise<ContactImportPreviewDTO> {
    const { layout, previewRows, totalRows } = indexImport(file, PREVIEW_ROWS);
    const { headers } = layout;
    if (headers.length === 0 || totalRows === 0) throw contactImportEmpty();
    if (totalRows > CONTACT_IMPORT_MAX_ROWS) {
      throw contactImportTooManyRows(totalRows, CONTACT_IMPORT_MAX_ROWS);
    }
    if (await this.imports.findProcessing(accountId)) {
      throw contactImportRunning();
    }

    await this.imports.discardPending(accountId, userId);
    const created = await this.imports.create({
      accountId,
      userId,
      fileName: fileName.trim().slice(0, MAX_FILE_NAME) || "contatos.csv",
      file,
      layout,
      totalRows,
    });
    return {
      import: created.toJSON(),
      headers,
      previewRows,
      detectedMapping: guessContactImportMapping(headers),
    };
  }
}
