import type { EmailBodyDTO } from "@kacto/shared-types";
import type { EmailTemplate } from "../entity/email-template.entity";

export type EmailTemplateData = EmailBodyDTO & {
  name: string;
  subject: string;
};

/** What is absent stays. The body is of the template's own format. */
export interface EmailTemplateChanges {
  name?: string | undefined;
  subject?: string | undefined;
  html?: string | undefined;
  text?: string | undefined;
}

/** Live templates only: a deleted one is never read again. */
export type TemplatePage = import("@shared/util/created-page").CreatedWindow & {
  search?: string | undefined;
};
export interface IEmailTemplatesRepository {
  /** The most recently edited first. */
  listSummaries(
    accountId: string,
    page: TemplatePage,
  ): Promise<import("@kacto/shared-types").EmailTemplateSummaryDTO[]>;
  list(accountId: string, page: TemplatePage): Promise<EmailTemplate[]>;
  findById(accountId: string, id: string): Promise<EmailTemplate | null>;
  /** Of every live template. */
  names(
    accountId: string,
    after?: string,
  ): Promise<{ id: string; name: string }[]>;
  create(accountId: string, data: EmailTemplateData): Promise<EmailTemplate>;
  update(
    accountId: string,
    id: string,
    changes: EmailTemplateChanges,
  ): Promise<EmailTemplate | null>;
  softDelete(accountId: string, id: string): Promise<boolean>;
}
