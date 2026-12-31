import { injectable } from "tsyringe";
import {
  SECTOR_MEMBER_LIMIT,
  type SectorDTO,
  type SectorInputDTO,
} from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { NotFoundError } from "@shared/error";
import type { CreatedWindow } from "@shared/util/created-page";
import type { ISectorsRepository } from "@modules/conversations/domain/repository/sectors-repository.interface";

const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");
@injectable()
export class PrismaSectorsRepository implements ISectorsRepository {
  async list(
    account_id: string,
    search: string,
    { before, take, membershipId }: CreatedWindow & { membershipId?: string },
    withMembers: boolean,
    id?: string,
  ): Promise<SectorDTO[]> {
    try {
      const activeLinks = {
        account_id,
        membership: {
          deleted_at: null,
          user: { deleted_at: null, status: "ACTIVE" as const },
        },
      };
      const rows = await prisma.sector.findMany({
        where: {
          account_id,
          deleted_at: null,
          ...(id && { id }),
          ...(withMembers &&
            membershipId && {
              members: {
                some: { ...activeLinks, membership_id: membershipId },
              },
            }),
          ...(search && {
            name_key: { contains: fold(search).replace(/[\\%_]/g, "\\$&") },
          }),
          ...(before && {
            OR: [
              { created_at: { lt: before.at } },
              { created_at: before.at, id: { lt: before.id } },
            ],
          }),
        },
        select: {
          id: true,
          name: true,
          emoji: true,
          color: true,
          created_at: true,
          ...(withMembers &&
            !id && {
              _count: { select: { members: { where: activeLinks } } },
            }),
        },
        take,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      });
      const members =
        withMembers && id && rows.length
          ? await prisma.sector_member.findMany({
              where: { ...activeLinks, sector_id: id },
              take: SECTOR_MEMBER_LIMIT,
              select: {
                membership: {
                  select: {
                    id: true,
                    user: {
                      select: { name: true, email: true, avatar_ref: true },
                    },
                  },
                },
              },
              orderBy: { membership: { user: { name: "asc" } } },
            })
          : undefined;
      return rows.map(({ id, name, emoji, color, created_at, _count }) => ({
        id,
        name,
        emoji,
        color,
        createdAt: created_at.toISOString(),
        ...(_count && { memberCount: _count.members }),
        ...(members && {
          members: members.map(({ membership: { id, user } }) => ({
            id,
            name: user.name,
            email: user.email,
            avatarRef: user.avatar_ref,
          })),
        }),
      }));
    } catch (e) {
      throw mapPrismaError(e);
    }
  }
  async save(
    account_id: string,
    { name, emoji, color, membershipIds }: SectorInputDTO,
    id?: string,
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
        // A concurrent removal must see and release the new links.
        if (membershipIds.length) {
          const active = await tx.$queryRaw<
            { id: string }[]
          >`SELECT m.id FROM account_membership m JOIN "user" u ON u.id=m.user_id
 WHERE m.account_id=${account_id} AND m.id=ANY(${membershipIds}::text[]) AND m.deleted_at IS NULL
 AND u.status='ACTIVE' AND u.deleted_at IS NULL ORDER BY m.id FOR SHARE OF m`;
          if (active.length !== membershipIds.length)
            throw new NotFoundError("Member not found");
        }
        const data = { name, name_key: fold(name), emoji, color };
        const sector = id
          ? await tx.sector.update({
              where: { account_id, id, deleted_at: null },
              data,
              select: { id: true },
            })
          : await tx.sector.create({
              data: { ...data, account_id },
              select: { id: true },
            });
        if (id)
          await tx.sector_member.deleteMany({
            where: { account_id, sector_id: id },
          });
        if (membershipIds.length)
          await tx.sector_member.createMany({
            data: membershipIds.map((membership_id) => ({
              account_id,
              membership_id,
              sector_id: sector.id,
            })),
          });
        return sector.id;
      });
    } catch (e) {
      throw mapPrismaError(e);
    }
  }
  async remove(account_id: string, id: string) {
    try {
      await prisma.$transaction(async (tx) => {
        // Serialize assignment and deletion. Unlink archived chats too, without changing their activity.
        await tx.$queryRaw`SELECT id FROM sector WHERE deleted_at IS NULL AND account_id=${account_id} AND id=${id} FOR UPDATE`;
        await tx.$executeRaw`UPDATE chat SET sector_id=NULL WHERE account_id=${account_id} AND sector_id=${id}`;
        await tx.sector_member.deleteMany({
          where: { sector_id: id, account_id },
        });
        await tx.sector.update({
          data: { deleted_at: new Date() },
          where: { account_id, id, deleted_at: null },
          select: { id: true },
        });
      });
    } catch (e) {
      throw mapPrismaError(e);
    }
  }
  async assign(account_id: string, chatId: string, sectorId: string | null) {
    try {
      await prisma.$transaction(async (tx) => {
        if (sectorId) {
          const rows = await tx.$queryRaw<
            { id: string }[]
          >`SELECT id FROM sector WHERE deleted_at IS NULL AND account_id=${account_id} AND id=${sectorId} FOR SHARE`;
          if (!rows.length) throw new NotFoundError("Sector not found");
        }
        await tx.chat.update({
          where: {
            account_id,
            id: chatId,
            deleted_at: null,
            device: { is_notifier: false, deleted_at: null },
          },
          data: { sector_id: sectorId },
          select: { id: true },
        });
      });
    } catch (e) {
      throw mapPrismaError(e);
    }
  }
}
