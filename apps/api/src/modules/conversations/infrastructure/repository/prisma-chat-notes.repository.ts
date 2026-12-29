import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { CreatedWindow } from "@shared/util/created-page";
import type {
  ChatScope,
  IChatNotesRepository,
} from "@modules/conversations/domain/repository/chat-notes-repository.interface";

const select = {
  id: true,
  chat_id: true,
  created_at: true,
  body: true,
  author: { select: { name: true } },
} as const;
const dto = (row: {
  id: string;
  chat_id: string;
  created_at: Date;
  body: string;
  author: { name: string } | null;
}) => ({
  id: row.id,
  chatId: row.chat_id,
  createdAt: row.created_at.toISOString(),
  body: row.body,
  authorName: row.author?.name ?? null,
});
@injectable()
export class PrismaChatNotesRepository implements IChatNotesRepository {
  async list(
    { accountId, chatId }: ChatScope,
    { before, take }: CreatedWindow,
  ) {
    try {
      const rows = await prisma.chat_note.findMany({
        where: {
          account_id: accountId,
          chat_id: chatId,
          chat: { deleted_at: null },
          ...(before && {
            OR: [
              { created_at: { lt: before.at } },
              { created_at: before.at, id: { lt: before.id } },
            ],
          }),
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take,
        select,
      });
      return rows.map(dto);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  save(scope: ChatScope, userId: string, body: string, id?: string) {
    return this.write(scope, { userId, body }, id);
  }
  async remove(scope: ChatScope, id: string) {
    await this.write(scope, null, id);
  }
  private async write(
    { accountId, chatId }: ChatScope,
    input: { userId: string; body: string } | null,
    id?: string,
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
        const { device_id } = await tx.chat.findFirstOrThrow({
          where: { id: chatId, account_id: accountId, deleted_at: null },
          select: { device_id: true },
        });
        const scope = { account_id: accountId, chat_id: chatId, device_id };
        const row =
          id === undefined && input
            ? await tx.chat_note.create({
                data: {
                  ...scope,
                  body: input.body,
                  author_user_id: input.userId,
                },
                select,
              })
            : input
              ? await tx.chat_note.update({
                  where: { id: id!, ...scope },
                  data: { body: input.body },
                  select,
                })
              : await tx.chat_note.delete({
                  where: { id: id!, ...scope },
                  select,
                });
        await tx.$queryRaw`SELECT live_event(${accountId}, 'chat.notes_updated', ${device_id}, ${chatId}, NULL)::text`;
        return dto(row);
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
