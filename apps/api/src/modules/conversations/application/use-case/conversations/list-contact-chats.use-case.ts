import { cursorScope } from "@shared/util/page-cursor";
import { readPosition, scopedPage } from "@shared/util/scoped-page";
import { inject, injectable } from "tsyringe";
import type { AssigneeDTO, DeviceType } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { toAssigneeDTO } from "@modules/conversations/domain/entity/chat.entity";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";

export const CONTACT_CHATS_DEFAULT_LIMIT = 20;
export const CONTACT_CHATS_MAX_LIMIT = 50;

export interface ListContactChatsInput {
  accountId: string;
  contactId: string;
  limit?: number;
  types?: readonly DeviceType[] | undefined;
}

/** A chat of a contact: where it is and who answers it. */
export interface ContactChat {
  id: string;
  deviceId: string;
  type: DeviceType;
  lastMessageAt: string | null;
  assignee: AssigneeDTO | null;
}

/** The chats a person has in every device of the account, the one with the
 *  newest message first. A contact that is nobody's has none. */
@injectable()
export class ListContactChatsUseCase {
  constructor(
    @inject(DI_TOKENS.ConversationsRepository)
    private readonly conversations: IConversationsRepository,
  ) {}

  async execute(input: ListContactChatsInput): Promise<ContactChat[]> {
    return (await this.page(input)).chats.map(({ jid: _jid, ...chat }) => chat);
  }

  async page({
    accountId,
    contactId,
    limit = CONTACT_CHATS_DEFAULT_LIMIT,
    types,
    cursor,
  }: ListContactChatsInput & { cursor?: string | undefined }) {
    const scope = cursorScope("contact-chats", accountId, contactId, types);
    const size = Math.min(Math.max(limit, 1), CONTACT_CHATS_MAX_LIMIT);
    const chats = await this.conversations.listChatsByContact(
      accountId,
      contactId,
      size + 1,
      types,
      readPosition(scope, cursor, true),
    );
    const rows = chats.map((chat) => {
      const { type, lastMessageAt } = chat.toJSON();
      return {
        id: chat.id,
        jid: chat.jid,
        deviceId: chat.deviceId,
        type,
        lastMessageAt,
        assignee: toAssigneeDTO(chat.assignee),
      };
    });
    const { items, nextCursor } = scopedPage(
      scope,
      rows,
      size,
      (c) => c.lastMessageAt,
    );
    return { chats: items, nextCursor };
  }
}
