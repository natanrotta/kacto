import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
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
  save(scope: ChatScope, userId: string, body: string, id?: string) {
    return this.notes.save(scope, userId, body, id);
  }
  remove(scope: ChatScope, id: string) {
    return this.notes.remove(scope, id);
  }
}
