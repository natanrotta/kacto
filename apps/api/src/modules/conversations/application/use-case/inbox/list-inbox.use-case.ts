import { cursorScope, scopedCursor } from "@shared/util/page-cursor";
import { inject, injectable } from "tsyringe";
import type { InboxPageDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ListChatPreviewsDTO } from "@modules/conversations/application/dto/conversation.dto";
import { accountDevices } from "@modules/conversations/application/service/account-devices";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import { decodeCursor, encodeCursor } from "@shared/util/page-cursor";
import type { IDevicesRepository } from "@modules/devices/domain/repository/devices-repository.interface";

/** The inbox: the chats of every device of the account (or of the ones asked
 *  for), on a tab, the most recent first, a page at a time. The dashboard
 *  reads it, and an agent does to find its chats (`assignee`). */
@injectable()
export class ListInboxUseCase {
  constructor(
    @inject(DI_TOKENS.DevicesRepository)
    private readonly devicesRepository: IDevicesRepository,
    @inject(DI_TOKENS.ConversationsRepository)
    private readonly conversations: IConversationsRepository,
  ) {}

  async execute(
    accountId: string,
    {
      deviceIds,
      types,
      tab,
      search,
      from,
      to,
      chatIds,
      cursor,
      allowLegacyCursor,
      includeDealPreview,
      limit,
      assignee,
      sectorId,
      reply,
      service,
      window,
    }: ListChatPreviewsDTO & {
      allowLegacyCursor?: boolean;
      includeDealPreview?: boolean;
    },
  ): Promise<InboxPageDTO> {
    const position = scopedCursor(
      cursorScope(
        "inbox",
        accountId,
        deviceIds?.slice().sort(),
        types?.slice().sort(),
        tab,
        search,
        from,
        to,
        chatIds?.slice().sort(),
        assignee,
        reply,
        window,
        ...(sectorId ? [sectorId] : []),
        ...(service ? ["service", service] : []),
      ),
      allowLegacyCursor,
    );
    const { chats, next } = await this.conversations.listInbox(accountId, {
      ...(includeDealPreview && { includeDealPreview }),
      deviceIds: await accountDevices(
        this.devicesRepository,
        accountId,
        deviceIds,
      ),
      types,
      tab,
      search,
      from,
      to,
      chatIds,
      assignee,
      sectorId,
      reply,
      service,
      window,
      after:
        cursor === undefined
          ? undefined
          : decodeCursor(position.decode(cursor)),
      limit,
    });
    return {
      chats: chats.map((preview) => preview.toJSON()),
      nextCursor: next ? position.encode(encodeCursor(next)) : null,
      serverTime: new Date().toISOString(),
    };
  }
}
