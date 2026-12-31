import { inject, injectable } from "tsyringe";
import type { ContactImportDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { contactImportNotFound } from "@modules/contacts/application/service/contact-errors";
import type { IContactImportsRepository } from "@modules/contacts/domain/repository/contact-imports-repository.interface";

/**
 * Stops an import. One waiting to start is dropped (null); one running ends
 * CANCELED, with the lines read so far kept (its turn stops before the next
 * batch); one that ended stays as it is.
 */
@injectable()
export class CancelContactImportUseCase {
  constructor(
    @inject(DI_TOKENS.ContactImportsRepository)
    private readonly imports: IContactImportsRepository,
  ) {}

  async execute(
    accountId: string,
    id: string,
    owner?: string,
  ): Promise<ContactImportDTO | null> {
    const found = await this.imports.findById(accountId, id, owner);
    if (!found) throw contactImportNotFound();
    if (found.isPending && (await this.imports.remove(accountId, id, owner))) {
      return null;
    }
    // Running, or it started while it was being dropped: it is stopped.
    if (found.isPending || found.isProcessing) {
      const canceled = await this.imports.finish(
        accountId,
        id,
        {
          status: "CANCELED",
        },
        owner,
      );
      // It ended meanwhile: what it is now.
      if (canceled) return canceled.toJSON();
      const current = await this.imports.findById(accountId, id, owner);
      if (!current) throw contactImportNotFound();
      return current.toJSON();
    }
    return found.toJSON();
  }
}
