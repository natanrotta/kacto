import { inject, injectable } from "tsyringe";
import {
  EMAIL_TEMPLATE_LIMITS,
  type MarketplacePartDTO,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { CreateEmailTemplateUseCase } from "@modules/email-marketing/application/use-case/templates";
import type { IEmailTemplatesRepository } from "@modules/email-marketing/domain/repository/email-templates-repository.interface";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  emailPart,
  type MarketplaceEmail,
  type ModelContents,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { freeName } from "@modules/marketplace/util/free-name";

/** The e-mails of a model: always new templates, each under a free name. Two
 *  templates may have the same name, so one taken in the meantime is not an
 *  error. */
@injectable()
export class EmailPartsService {
  constructor(
    @inject(DI_TOKENS.EmailTemplatesRepository)
    private readonly templates: IEmailTemplatesRepository,
    @inject(CreateEmailTemplateUseCase)
    private readonly createTemplate: CreateEmailTemplateUseCase,
  ) {}

  /** What `apply` would do now, each with its body to be seen. */
  async plan(
    accountId: string,
    emails: MarketplaceEmail[],
  ): Promise<MarketplacePartDTO[]> {
    const named = await this.named(accountId, emails);
    return named.map(({ part, body }) => ({ ...part, body }));
  }

  /** `chosen` is the name of a model that is one e-mail. One of a series, which
   *  has a day, keeps its own even when the others are left out. */
  async apply(
    accountId: string,
    { kind, emails }: ModelContents,
    chosen?: string,
  ): Promise<AppliedPart[]> {
    const isOne =
      kind === "emails" && emails.length === 1 && emails[0]?.day === undefined;
    const parts: AppliedPart[] = [];
    for (const { part, body } of await this.named(accountId, emails)) {
      const { id, name } = await this.createTemplate.execute({
        accountId,
        name: (isOne && chosen) || part.label,
        subject: part.subject,
        ...body,
      });
      parts.push({ ...part, label: name, id });
    }
    return parts;
  }

  /** Each e-mail as a piece under a free name, and its body apart. */
  private async named(accountId: string, emails: MarketplaceEmail[]) {
    if (emails.length === 0) return [];
    const taken = await this.templates.names(accountId);
    return emails.map(({ name, subject, day, ...body }) => ({
      part: {
        key: emailPart(name),
        type: "email" as const,
        label: freeName(name, taken, EMAIL_TEMPLATE_LIMITS.name),
        subject,
        format: body.format,
        ...(day !== undefined && { day }),
        isNew: true,
      },
      body,
    }));
  }
}
