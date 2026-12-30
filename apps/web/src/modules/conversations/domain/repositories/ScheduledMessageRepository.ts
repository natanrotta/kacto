import type {
  AccountScheduleFilters,
  AccountScheduledMessageDTO,
  CursorPage,
  ScheduledMessagesPage,
} from "@kacto/shared-types";
import type {
  ScheduledMessage,
  ScheduledMessageDraft,
} from "@/modules/conversations/domain/entities/ScheduledMessage";

export interface ScheduledMessageRepository {
  /** Pending and failed messages on all devices visible to the user. */
  listAccount(
    cursor: string | null,
    signal: AbortSignal,
    filters?: AccountScheduleFilters,
  ): Promise<CursorPage<AccountScheduledMessageDTO>>;
  /** The ones of the chat that wait or that failed, the earliest first. */
  list(
    chatId: string,
    signal?: AbortSignal,
    cursor?: string | null,
  ): Promise<ScheduledMessagesPage | ScheduledMessage[]>;
  /** Schedules a text for the chat, 5 minutes to 90 days ahead. */
  create(
    chatId: string,
    draft: ScheduledMessageDraft,
  ): Promise<ScheduledMessage>;
  /** Changes the text or the time of one that waits or that failed; it waits
   *  again afterwards. */
  update(
    id: string,
    draft: Partial<ScheduledMessageDraft>,
  ): Promise<ScheduledMessage>;
  /** Gives one up: it leaves the chat's list. */
  cancel(id: string): Promise<void>;
}
