import { pageHeaders } from "@/core/http/page";
import type {
  AccountScheduleFilters,
  AccountScheduledMessageDTO,
  CursorPage,
  CreateScheduledMessageRequestDTO,
  ScheduledMessageDTO,
  ScheduledMessagesResponseDTO,
  ScheduledMessagesPage,
  UpdateScheduledMessageRequestDTO,
} from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { ScheduledMessageRepository } from "@/modules/conversations/domain/repositories/ScheduledMessageRepository";
import type {
  ScheduledMessage,
  ScheduledMessageDraft,
} from "@/modules/conversations/domain/entities/ScheduledMessage";

export class HttpScheduledMessageRepository implements ScheduledMessageRepository {
  listAccount(
    cursor: string | null,
    signal: AbortSignal,
    filters: AccountScheduleFilters = {},
  ) {
    return httpClient.post<never, CursorPage<AccountScheduledMessageDTO>>(
      "/scheduled-messages",
      { ...filters, ...(cursor && { cursor }) },
      { signal },
    );
  }
  async list(
    chatId: string,
    signal?: AbortSignal,
    cursor?: string | null,
  ): Promise<ScheduledMessagesPage | ScheduledMessage[]> {
    const page = await httpClient.get<
      never,
      ScheduledMessagesResponseDTO | ScheduledMessagesPage
    >(`/chats/${chatId}/scheduled-messages`, {
      signal,
      headers: pageHeaders,
      params: cursor ? { cursor } : {},
    });
    return "meta" in page ? page : page.items;
  }

  create(
    chatId: string,
    draft: ScheduledMessageDraft,
  ): Promise<ScheduledMessage> {
    return httpClient.post<
      never,
      ScheduledMessageDTO,
      CreateScheduledMessageRequestDTO
    >(`/chats/${chatId}/scheduled-messages`, draft);
  }

  update(
    id: string,
    draft: Partial<ScheduledMessageDraft>,
  ): Promise<ScheduledMessage> {
    return httpClient.patch<
      never,
      ScheduledMessageDTO,
      UpdateScheduledMessageRequestDTO
    >(`/scheduled-messages/${id}`, draft);
  }

  async cancel(id: string): Promise<void> {
    await httpClient.delete(`/scheduled-messages/${id}`);
  }
}
