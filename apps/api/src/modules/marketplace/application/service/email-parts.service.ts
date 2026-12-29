import { inject, injectable } from "tsyringe";
import { type MarketplacePartDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { CreateEmailTemplateUseCase } from "@modules/email-marketing/application/use-case/templates";
import type { IEmailTemplatesRepository } from "@modules/email-marketing/domain/repository/email-templates-repository.interface";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  emailPart,
  type MarketplaceEmail,
  type ModelContents,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { matchPart, matchingParts } from "@modules/marketplace/util/match-part";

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
    previous?: AppliedPart[],
  ): Promise<MarketplacePartDTO[]> {
    const named = await this.named(accountId, emails, previous);
    return named.map(({ part, body }) => ({ ...part, body }));
  }

  /** `chosen` is the name of a model that is one e-mail. One of a series, which
   *  has a day, keeps its own even when the others are left out. */
  async apply(
    accountId: string,
    { kind, emails, previous }: ModelContents,
    chosen?: string,
  ): Promise<AppliedPart[]> {
    const isOne =
      kind === "emails" && emails.length === 1 && emails[0]?.day === undefined;
    const parts: AppliedPart[] = [];
    for (const { part, body, found } of await this.named(
      accountId,
      emails,
      previous,
      isOne ? chosen : undefined,
    )) {
      if (found) {
        parts.push({ ...part, id: found.id });
        continue;
      }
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

  private async named(
    accountId: string,
    emails: MarketplaceEmail[],
    previous?: AppliedPart[],
    chosen?: string,
  ) {
    if (emails.length === 0) return [];
    const existing = await matchingParts(
      (after) => this.templates.names(accountId, after),
      emails,
      previous,
      "email",
      chosen,
    );
    return emails.map(({ name, subject, day, ...body }) => {
      const key = emailPart(name);
      const found = matchPart(existing, previous, "email", key, name, chosen);
      return {
        found,
        part: {
          key,
          type: "email" as const,
          label: found?.name ?? name,
          subject,
          format: body.format,
          ...(day !== undefined && { day }),
          isNew: !found,
        },
        body,
      };
    });
  }
}
