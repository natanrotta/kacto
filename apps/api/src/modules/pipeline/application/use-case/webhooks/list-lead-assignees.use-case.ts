import { inject, injectable } from "tsyringe";
import { assigneePage, type AssigneeQuery } from "@shared/util/assignee-page";
import { DI_TOKENS } from "@core/container/tokens";
import type { ILeadAssigneesRepository } from "@modules/pipeline/domain/repository/lead-assignees-repository.interface";

/** Whom a webhook of the account can give its leads to. */
@injectable()
export class ListLeadAssigneesUseCase {
  constructor(
    @inject(DI_TOKENS.LeadAssigneesRepository)
    private readonly assignees: ILeadAssigneesRepository,
  ) {}

  execute(accountId: string, query: AssigneeQuery = {}) {
    return assigneePage(["lead", accountId], query, (win) =>
      this.assignees.list(accountId, win),
    );
  }
}
