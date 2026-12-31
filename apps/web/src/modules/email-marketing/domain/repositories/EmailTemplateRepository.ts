import type { CursorPage, EmailTemplateSummaryDTO } from "@kacto/shared-types";
import type {
  CreateEmailTemplateInput,
  EmailTemplate,
  EmailTestSend,
  UpdateEmailTemplateInput,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

export interface EmailTemplateRepository {
  /** The most recently edited first. */
  list(
    signal?: AbortSignal,
    query?: { cursor?: string; search?: string },
  ): Promise<CursorPage<EmailTemplateSummaryDTO> | EmailTemplateSummaryDTO[]>;
  getById(id: string, signal?: AbortSignal): Promise<EmailTemplate>;
  create(input: CreateEmailTemplateInput): Promise<EmailTemplate>;
  update(id: string, input: UpdateEmailTemplateInput): Promise<EmailTemplate>;
  delete(id: string): Promise<void>;
  /** Sends it to the signed-in user's own e-mail. */
  sendTest(id: string): Promise<EmailTestSend>;
}
