import { injectable } from "tsyringe";
import { startTransaction } from "@core/database/transaction";
import { NotFoundError } from "@shared/error";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type {
  ChatScope,
  IChatNotesRepository,
} from "@modules/conversations/domain/repository/chat-notes-repository.interface";
import { type MessageRow, WITHOUT_RAW, WITH_JID } from "./conversation-records";
import { toMessage } from "./message-queries";

@injectable()
export class PrismaChatNotesRepository implements IChatNotesRepository {
  save(scope: ChatScope, userId: string, body: string, id?: string) {
    return this.write(scope, id ? { id, body } : { userId, body });
  }

  async remove(scope: ChatScope, id: string) {
    await this.write(scope, { id });
  }

  private async write(
    { accountId, chatId }: ChatScope,
    input: { userId: string; body: string } | { id: string; body?: string },
  ) {
    try {
      return await startTransaction(
        async (tx) => {
          const scope = {
            account_id: accountId,
            chat_id: chatId,
            type: "INTERNAL",
            content_type: "note",
          } as const;
          const read = { omit: WITHOUT_RAW, include: WITH_JID };
          let row: MessageRow;
          if ("id" in input) {
            const where = {
              id: input.id,
              ...scope,
              chat: {
                deleted_at: null,
                device: { is_notifier: false, deleted_at: null },
              },
            };
            row =
              input.body === undefined
                ? await tx.message.delete({ where, ...read })
                : await tx.message.update({
                    where,
                    data: {
                      content: JSON.stringify({ text: input.body }),
                      edited_at: new Date(),
                    },
                    ...read,
                  });
          } else {
            const content = JSON.stringify({ text: input.body });
            const [chat, author] = await Promise.all([
              tx.chat.findFirst({
                where: {
                  id: chatId,
                  account_id: accountId,
                  deleted_at: null,
                  device: { is_notifier: false, deleted_at: null },
                },
                select: { device_id: true },
              }),
              tx.user.findUnique({
                where: { id: input.userId },
                select: { name: true },
              }),
            ]);
            if (!chat || !author)
              throw new NotFoundError("Chat or author unavailable");
            row = await tx.message.create({
              data: {
                ...scope,
                device_id: chat.device_id,
                content,
                source: "dashboard",
                sent_by_user_id: input.userId,
                sender_name: author.name,
                occurred_at: new Date(),
              },
              ...read,
            });
          }
          if ("id" in input && input.body === undefined) {
            await tx.$executeRaw`INSERT INTO archived_chat_note(id,account_id,device_id,chat_id,content,author_id,occurred_at,edited_at)
           VALUES(${row.id},${accountId},${row.device_id},${chatId},${row.content},${row.sent_by_user_id},${row.occurred_at},${row.edited_at})`;
          }
          await tx.$queryRaw`SELECT live_event(${accountId}, 'message.updated', ${row.device_id}, ${chatId}, ${row.id})::text`;
          return toMessage(row, new Map(), new Map());
        },
        { timeout: 12000, maxWait: 5000 },
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
