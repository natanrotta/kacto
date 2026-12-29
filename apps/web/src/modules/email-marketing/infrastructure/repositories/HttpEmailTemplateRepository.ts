import { pageHeaders } from "@/core/http/page";
import type { CursorPage, EmailTemplateSummaryDTO } from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { EmailTemplateRepository } from "@/modules/email-marketing/domain/repositories/EmailTemplateRepository";
import type {
  CreateEmailTemplateInput,
  EmailTemplate,
  EmailTestSend,
  UpdateEmailTemplateInput,
} from "@/modules/email-marketing/domain/entities/EmailMarketing";

const PATH = "/email-marketing/templates";

export class HttpEmailTemplateRepository implements EmailTemplateRepository {
  list(
    signal?: AbortSignal,
    query?: { cursor?: string; search?: string },
  ): Promise<CursorPage<EmailTemplateSummaryDTO> | EmailTemplateSummaryDTO[]> {
    return httpClient.get<
      never,
      CursorPage<EmailTemplateSummaryDTO> | EmailTemplateSummaryDTO[]
    >(PATH, { signal, params: query, headers: pageHeaders });
  }

  getById(id: string, signal?: AbortSignal): Promise<EmailTemplate> {
    return httpClient.get<never, EmailTemplate>(`${PATH}/${id}`, { signal });
  }

  create(input: CreateEmailTemplateInput): Promise<EmailTemplate> {
    return httpClient.post<CreateEmailTemplateInput, EmailTemplate>(
      PATH,
      input,
    );
  }

  update(id: string, input: UpdateEmailTemplateInput): Promise<EmailTemplate> {
    return httpClient.patch<UpdateEmailTemplateInput, EmailTemplate>(
      `${PATH}/${id}`,
      input,
    );
  }

  delete(id: string): Promise<void> {
    return httpClient.delete<never, void>(`${PATH}/${id}`);
  }

  sendTest(id: string): Promise<EmailTestSend> {
    return httpClient.post<never, EmailTestSend>(`${PATH}/${id}/test`);
  }
}
