import type { ChatNoteDTO } from "@kacto/shared-types";
import type { CreatedWindow } from "@shared/util/created-page";

export interface ChatScope {
  accountId: string;
  chatId: string;
}
export interface IChatNotesRepository {
  list(scope: ChatScope, window: CreatedWindow): Promise<ChatNoteDTO[]>;
  save(
    scope: ChatScope,
    userId: string,
    body: string,
    id?: string,
  ): Promise<ChatNoteDTO>;
  remove(scope: ChatScope, id: string): Promise<void>;
}
