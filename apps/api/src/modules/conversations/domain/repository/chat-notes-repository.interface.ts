import type { ChatMessage } from "../entity/chat-message.entity";

export interface ChatScope {
  accountId: string;
  chatId: string;
}
export interface IChatNotesRepository {
  save(
    scope: ChatScope,
    userId: string,
    body: string,
    id?: string,
  ): Promise<ChatMessage>;
  remove(scope: ChatScope, id: string): Promise<void>;
}
