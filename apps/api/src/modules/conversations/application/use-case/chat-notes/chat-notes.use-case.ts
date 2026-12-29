import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { createdPage, type PageQuery } from "@shared/util/created-page";
import type {
  ChatScope,
  IChatNotesRepository,
} from "@modules/conversations/domain/repository/chat-notes-repository.interface";

@injectable()
export class ChatNotesUseCase {
  constructor(
    @inject(DI_TOKENS.ChatNotesRepository)
    private readonly notes: IChatNotesRepository,
  ) {}
  async list(scope: ChatScope, query: PageQuery) {
    const page = createdPage(
      "chat-notes:" + scope.chatId,
      scope.accountId,
      query,
    );
    const rows = await this.notes.list(scope, page.window);
    return page.result(rows.slice(0, page.limit), rows.length > page.limit);
  }
  save(scope: ChatScope, userId: string, body: string, id?: string) {
    return this.notes.save(scope, userId, body, id);
  }
  remove(scope: ChatScope, id: string) {
    return this.notes.remove(scope, id);
  }
}
