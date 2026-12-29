import { inject, injectable } from "tsyringe";
import { createdPage, type PageQuery } from "@shared/util/created-page";
import { DI_TOKENS } from "@core/container/tokens";
import type { IEmailTemplatesRepository } from "@modules/email-marketing/domain/repository/email-templates-repository.interface";

/** The account's live templates, the most recently edited first. */
@injectable()
export class ListEmailTemplatesUseCase {
  constructor(
    @inject(DI_TOKENS.EmailTemplatesRepository)
    private readonly templates: IEmailTemplatesRepository,
  ) {}

  async summaries(
    accountId: string,
    query: PageQuery & { search?: string | undefined } = {},
  ) {
    const page = createdPage("email-templates", accountId, query);
    const items = await this.templates.listSummaries(accountId, {
      ...page.window,
      search: query.search,
    });
    return page.result(
      items.slice(0, page.limit),
      items.length > page.limit,
      (item) => item.updatedAt,
    );
  }
  async execute(
    accountId: string,
    query: PageQuery & { search?: string | undefined } = {},
  ) {
    const page = createdPage("email-templates", accountId, query);
    const templates = await this.templates.list(accountId, {
      ...page.window,
      search: query.search,
    });
    return page.result(
      templates.slice(0, page.limit).map((template) => template.toJSON()),
      templates.length > page.limit,
      (item) => item.updatedAt,
    );
  }
}
