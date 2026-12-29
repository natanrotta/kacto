import { inject, injectable } from "tsyringe";
import {
  emailTemplateRefusal,
  type EmailTemplateDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { UpdateEmailTemplateDTO } from "@modules/email-marketing/application/dto/email-template.dto";
import {
  emailTemplateNotFound,
  emailTemplateVariableRefused,
} from "@modules/email-marketing/application/service/email-errors";
import { assertTemplateFormat } from "@modules/email-marketing/application/service/template-format.service";
import type { IEmailTemplatesRepository } from "@modules/email-marketing/domain/repository/email-templates-repository.interface";
import { sanitizeEmailHtml } from "@modules/email-marketing/util/email-html-sanitizer";

export interface UpdateEmailTemplateInput extends UpdateEmailTemplateDTO {
  accountId: string;
  id: string;
}

/** The body only in the template's own format, which never changes. */
@injectable()
export class UpdateEmailTemplateUseCase {
  constructor(
    @inject(DI_TOKENS.EmailTemplatesRepository)
    private readonly templates: IEmailTemplatesRepository,
  ) {}

  async execute({
    accountId,
    id,
    html,
    ...changes
  }: UpdateEmailTemplateInput): Promise<EmailTemplateDTO> {
    if (html !== undefined || changes.text !== undefined) {
      const saved = await this.templates.findById(accountId, id);
      if (!saved) throw emailTemplateNotFound();
      assertTemplateFormat(saved.body.format, { html, text: changes.text });
    }
    const content = {
      ...changes,
      ...(html === undefined ? {} : { html: sanitizeEmailHtml(html) }),
    };
    const refusal = emailTemplateRefusal(content);
    if (refusal) throw emailTemplateVariableRefused(refusal);
    const template = await this.templates.update(accountId, id, content);
    if (!template) throw emailTemplateNotFound();
    return template.toJSON();
  }
}
