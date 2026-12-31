import { assertTemplateAccess } from "../../service/template-access";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ICustomFieldErasureQueue } from "@modules/custom-fields/domain/provider/custom-field-erasure-queue.interface";
import type { ICustomFieldTemplatesRepository } from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";
import { customTemplateNotFound } from "@modules/custom-fields/domain/value-object/custom-field-errors";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

import { TRASH_RETENTION_MS } from "@shared/util/trash-retention";

/** Hide immediately. The worker rechecks expiry under the template lock. */
@injectable()
export class DeleteCustomFieldTemplateUseCase {
  constructor(
    @inject(DI_TOKENS.CustomFieldTemplatesRepository)
    private readonly templates: ICustomFieldTemplatesRepository,
    @inject(DI_TOKENS.CustomFieldErasureQueue)
    private readonly erasures: ICustomFieldErasureQueue,
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {}

  async execute(
    accountId: string,
    id: string,
    features?: readonly string[],
  ): Promise<void> {
    await assertTemplateAccess(this.templates, accountId, id, features);
    if (!(await this.templates.delete(accountId, id, features)))
      throw customTemplateNotFound();
    try {
      await this.erasures.run(
        accountId,
        id,
        new Date(Date.now() + TRASH_RETENTION_MS),
      );
    } catch (error) {
      // It is deleted all the same: the next start of the process asks again.
      this.logger.error(
        {
          service: "custom-field-erasure",
          templateId: id,
          error: error instanceof Error ? error.name : "unknown",
        },
        "the erasure of a deleted template was not asked for",
      );
    }
  }
}
