import { inject, injectable } from "tsyringe";
import {
  emailTemplateRefusal,
  type EmailTemplateDTO,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { CreateEmailTemplateDTO } from "@modules/email-marketing/application/dto/email-template.dto";
import { emailTemplateVariableRefused } from "@modules/email-marketing/application/service/email-errors";
import type { IEmailTemplatesRepository } from "@modules/email-marketing/domain/repository/email-templates-repository.interface";
import { sanitizeEmailHtml } from "@modules/email-marketing/util/email-html-sanitizer";

export type CreateEmailTemplateInput = CreateEmailTemplateDTO & {
  accountId: string;
};

/** HTML is saved sanitized: what was taken out is gone. Raw text is saved as
 *  it is: the sanitizer would read a `<` in it as a tag. A variable is checked
 *  in what is saved, which is what is sent. */
@injectable()
export class CreateEmailTemplateUseCase {
  constructor(
    @inject(DI_TOKENS.EmailTemplatesRepository)
    private readonly templates: IEmailTemplatesRepository,
  ) {}

  async execute({
    accountId,
    ...template
  }: CreateEmailTemplateInput): Promise<EmailTemplateDTO> {
    const content =
      template.format === "HTML"
        ? { ...template, html: sanitizeEmailHtml(template.html) }
        : template;
    const refusal = emailTemplateRefusal(content);
    if (refusal) throw emailTemplateVariableRefused(refusal);
    const created = await this.templates.create(accountId, content);
    return created.toJSON();
  }
}
