import { inject, injectable } from "tsyringe";
import type { TemplateSyncDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { OfficialMetaService } from "@modules/whatsapp-official/application/service/official-meta.service";
import { TemplateImportService } from "@modules/whatsapp-official/application/service/template-import.service";
import type { IOfficialAccountsRepository } from "@modules/whatsapp-official/domain/repository/official-accounts-repository.interface";
import { pendingSync } from "@modules/whatsapp-official/domain/value-object/template-sync-summary";
import { officialAccountPages } from "./official-account-pages";

/** Manual and webhook requests share a durable job per WABA. */
@injectable()
export class SyncAccountTemplatesUseCase {
  constructor(
    @inject(DI_TOKENS.OfficialMetaService)
    private readonly official: OfficialMetaService,
    @inject(DI_TOKENS.OfficialAccountsRepository)
    private readonly accounts: IOfficialAccountsRepository,
    @inject(DI_TOKENS.TemplateImportService)
    private readonly templateImport: TemplateImportService,
  ) {}

  async execute(
    accountId: string,
    deviceId: string | null,
  ): Promise<TemplateSyncDTO | null> {
    this.official.assertEnabled();
    const startedAt = new Date();
    let accepted = false;
    for await (const wabas of officialAccountPages(
      this.accounts,
      accountId,
      deviceId,
    )) {
      for (const waba of wabas) {
        await this.templateImport.importLater(waba.officialAccountId);
        accepted = true;
      }
    }
    return accepted ? pendingSync(startedAt) : null;
  }
}
