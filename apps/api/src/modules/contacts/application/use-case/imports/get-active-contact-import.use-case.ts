import { inject, injectable } from "tsyringe";
import type { ContactImportDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IContactImportsRepository } from "@modules/contacts/domain/repository/contact-imports-repository.interface";

/** The import of the account that is running, or null. */
@injectable()
export class GetActiveContactImportUseCase {
  constructor(
    @inject(DI_TOKENS.ContactImportsRepository)
    private readonly imports: IContactImportsRepository,
  ) {}

  async execute(
    accountId: string,
    owner?: string,
  ): Promise<ContactImportDTO | null> {
    const found = await this.imports.findProcessing(accountId, owner);
    return found?.toJSON() ?? null;
  }
}
