import type { EmailBodyDTO } from "@pingo/shared-types";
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
export interface IEmailTemplatesRepository {
  /** The most recently edited first. */
  list(accountId: string): Promise<EmailTemplate[]>;
  findById(accountId: string, id: string): Promise<EmailTemplate | null>;
  /** Of every live template. */
  names(accountId: string): Promise<{ id: string; name: string }[]>;
  create(accountId: string, data: EmailTemplateData): Promise<EmailTemplate>;
  update(
    accountId: string,
    id: string,
    changes: EmailTemplateChanges,
  ): Promise<EmailTemplate | null>;
  softDelete(accountId: string, id: string): Promise<boolean>;
}
