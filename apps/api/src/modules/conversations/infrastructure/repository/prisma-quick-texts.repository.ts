import { injectable } from "tsyringe";
import type { QuickTextInputDTO } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { CreatedWindow } from "@shared/util/created-page";
import type { IQuickTextsRepository } from "@modules/conversations/domain/repository/quick-texts-repository.interface";

const select = {
  id: true,
  title: true,
  shortcut: true,
  body: true,
  created_at: true,
  updated_at: true,
} as const;
const toDTO = ({
  created_at,
  updated_at,
  ...text
}: QuickTextInputDTO & { id: string; created_at: Date; updated_at: Date }) => ({
  ...text,
  createdAt: created_at.toISOString(),
  updatedAt: updated_at.toISOString(),
});
const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

@injectable()
export class PrismaQuickTextsRepository implements IQuickTextsRepository {
  async list(
    accountId: string,
    search: string,
    { before, take }: CreatedWindow,
  ) {
    try {
      const rows = await prisma.quick_text.findMany({
        where: {
          account_id: accountId,
          deleted_at: null,
          ...(search && {
            search_text: { contains: fold(search).replace(/[\\%_]/g, "\\$&") },
          }),
          ...(before && {
            OR: [
              { updated_at: { lt: before.at } },
              { updated_at: before.at, id: { lt: before.id } },
            ],
          }),
        },
        select,
        take,
        orderBy: [{ updated_at: "desc" }, { id: "desc" }],
      });
      return rows.map(toDTO);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  async save(accountId: string, input: QuickTextInputDTO, id?: string) {
    const { title, shortcut, body } = input;
    const data = {
      title,
      shortcut,
      body,
      shortcut_key: fold(shortcut),
      search_text: fold([shortcut, title, body].join(" ")),
    };
    try {
      const row = id
        ? await prisma.quick_text.update({
            where: { id, account_id: accountId, deleted_at: null },
            data,
            select,
          })
        : await prisma.quick_text.create({
            data: { ...data, account_id: accountId },
            select,
          });
      return toDTO(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  async remove(accountId: string, id: string) {
    try {
      await prisma.quick_text.update({
        data: { deleted_at: new Date() },
        where: { id, account_id: accountId, deleted_at: null },
        select: { id: true },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
