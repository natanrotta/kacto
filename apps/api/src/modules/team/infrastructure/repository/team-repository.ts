import {
  checkRole,
  requireAdmin,
  invitationPlan,
  replaceInvitation,
  membershipPlan,
  checkNewMember,
} from "../../domain/value-object/team-policy";
import { storeMail } from "@core/database/mail-outbox";
import type { MailIntent } from "@shared/provider/mail-provider.interface";
import { likeLiteral } from "@shared/util/search-terms";
import { consumeBudget } from "@core/database/request-budget";
import { releaseMemberWork } from "@core/database/active-member";
import { userOrigin } from "@modules/activity/domain/value-object/actor";
import { prisma } from "@core/database/prisma/prisma-client";
import { BadRequestError, ConflictError } from "@shared/error";
import { PAGE_SIZE, normalizeSeatFeatures } from "@kacto/shared-types";
import {
  invitationHash,
  type Actor,
  type Invite,
} from "../../domain/invitation";
import type { Prisma } from "@generated/prisma/client";
async function lockAccount(tx: Prisma.TransactionClient, id: string) {
  const locked = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM account WHERE id=${id} AND deleted_at IS NULL FOR NO KEY UPDATE`;
  if (!locked.length) throw new ConflictError("Invitation unavailable");
}
async function admin(tx: Prisma.TransactionClient, actor: Actor) {
  const seat = await tx.account_membership.findFirst({
    where: {
      user_id: actor.userId,
      account_id: actor.accountId,
      deleted_at: null,
      role: "ADMIN",
      account: { deleted_at: null },
      user: { deleted_at: null, status: "ACTIVE" },
    },
    select: {
      is_owner: true,
      account: { select: { features: { select: { key: true } } } },
    },
  });
  return requireAdmin(
    seat && {
      owner: seat.is_owner,
      features: seat.account.features.map((f) => f.key),
    },
  );
}
async function pending(
  tx: Prisma.TransactionClient,
  userId: string,
  token: string,
  lock = false,
) {
  const row = await tx.account_invite.findFirst({
    where: {
      token_hash: invitationHash(token),
      status: "PENDING",
      expires_at: { gt: new Date() },
      account: { deleted_at: null },
    },
    include: {
      account: { select: { name: true } },
      features: { select: { key: true } },
    },
  });
  if (
    !row ||
    !(await tx.user.findFirst({
      where: {
        id: userId,
        email: { equals: row.email, mode: "insensitive" },
        email_verified: true,
        status: "ACTIVE",
        deleted_at: null,
      },
    }))
  )
    throw new BadRequestError("Invalid invitation");
  if (lock) await lockAccount(tx, row.account_id);
  const sender = await admin(tx, {
    userId: row.invited_by,
    accountId: row.account_id,
  });
  checkRole(sender, row.role);
  return row;
}
export class TeamRepository {
  async list(
    actor: Actor,
    after: {
      member?: string;
      invitation?: string;
      search?: string;
      limit?: number;
    } = {},
  ) {
    const size = after.limit ?? PAGE_SIZE;
    const term = after.search
      ? { contains: likeLiteral(after.search), mode: "insensitive" as const }
      : undefined;
    const where = { account_id: actor.accountId };
    return prisma.$transaction(async (tx) => {
      await admin(tx, actor);
      const members =
        after.member === "end"
          ? []
          : await tx.account_membership.findMany({
              take: size + 1,
              where: {
                ...where,
                deleted_at: null,
                id: { gt: after.member },
                user: {
                  status: "ACTIVE",
                  deleted_at: null,
                  ...(term ? { OR: [{ name: term }, { email: term }] } : {}),
                },
              },
              select: {
                id: true,
                role: true,
                is_owner: true,
                user: { select: { name: true, email: true, avatar_ref: true } },
                features: { select: { key: true } },
              },
              orderBy: { id: "asc" },
            });
      // Legacy clients page the two streams independently. A bounded request shares its budget.
      const slots =
        after.limit == null ? size : Math.max(0, size - members.length);
      const invitations =
        after.invitation === "end"
          ? []
          : await tx.account_invite.findMany({
              take: slots + 1,
              where: {
                ...where,
                id: { gt: after.invitation },
                ...(term ? { email: term } : {}),
                status: "PENDING",
                expires_at: { gt: new Date() },
              },
              select: {
                id: true,
                email: true,
                role: true,
                expires_at: true,
                features: { select: { key: true } },
              },
              orderBy: { id: "asc" },
            });
      const cursor = (items: { id: string }[]) =>
        items.length > size ? items[size - 1]!.id : "end";
      const next = {
        member: cursor(members),
        invitation:
          invitations.length <= slots
            ? "end"
            : slots
              ? invitations[slots - 1]!.id
              : after.invitation,
      };
      return {
        members: members.slice(0, size),
        invitations: invitations.slice(0, slots),
        next: next.member === "end" && next.invitation === "end" ? null : next,
      };
    });
  }
  async deliveryFailed(token: string) {
    await prisma.account_invite.updateMany({
      where: { token_hash: invitationHash(token), status: "PENDING" },
      data: { status: "REVOKED" },
    });
  }
  async invite(
    actor: Actor,
    input: Invite,
    token: string,
    intent?: MailIntent,
  ) {
    return prisma.$transaction(async (tx) => {
      const account_id = actor.accountId;
      await lockAccount(tx, account_id);
      const sender = await admin(tx, actor);
      const now = new Date();
      const { email, features, expiresAt } = invitationPlan(sender, input, now);
      const member = await tx.account_membership.findFirst({
        where: {
          account_id,
          deleted_at: null,
          user: { email: { equals: email, mode: "insensitive" } },
        },
        select: { id: true },
      });
      checkNewMember(!!member);
      const previous = await tx.account_invite.findFirst({
        where: { account_id, email, status: "PENDING" },
      });
      if (previous)
        await tx.account_invite.update({
          where: { id: previous.id, status: "PENDING" },
          data: {
            status: replaceInvitation(
              sender,
              {
                role: previous.role,
                expiresAt: previous.expires_at,
                updatedAt: previous.updated_at,
              },
              now,
            ),
          },
        });
      await consumeBudget(tx, "invitation", account_id);
      const invite = await tx.account_invite.create({
        data: {
          account_id,
          email,
          role: input.role,
          invited_by: actor.userId,
          token_hash: invitationHash(token),
          expires_at: expiresAt,
          features: {
            create: features.map((key) => ({ key })),
          },
        },
      });
      await storeMail(tx, "invite", invite.id, invite.expires_at, intent);
    });
  }
  async change(
    actor: Actor,
    id: string,
    action: "REMOVE" | "TRANSFER" | "UPDATE",
    role: "ADMIN" | "USER",
    grants: string[],
  ) {
    await prisma.$transaction(async (tx) => {
      const account_id = actor.accountId;
      // Not FOR UPDATE: the event of every message refers to its account, with
      // the chat locked, and this goes on to the chats of who leaves.
      await tx.$queryRaw`SELECT id FROM account WHERE id=${account_id} FOR NO KEY UPDATE`;
      const sender = await admin(tx, actor);
      const member = await tx.account_membership.findFirst({
        where: {
          id,
          account_id,
          deleted_at: null,
          is_owner: false,
          user: { status: "ACTIVE", deleted_at: null },
        },
        select: { user_id: true, role: true },
      });
      const plan = membershipPlan(
        sender,
        actor.userId,
        member && { userId: member.user_id, role: member.role },
        action,
        role,
        grants,
      );
      if (plan.transfer)
        await tx.account_membership.update({
          where: {
            account_id_user_id: { account_id, user_id: actor.userId },
            is_owner: true,
          },
          data: { is_owner: false, version: { increment: 1 } },
        });
      await tx.account_membership_feature.deleteMany({
        where: { account_id, membership_id: id },
      });
      await tx.account_membership.update({
        where: { id, account_id },
        data: {
          role: plan.role,
          is_owner: plan.transfer,
          deleted_at: plan.remove ? new Date() : null,
          version: { increment: 1 },
        },
      });
      if (plan.features.length)
        await tx.account_membership_feature.createMany({
          data: plan.features.map((key) => ({
            account_id,
            membership_id: id,
            key,
          })),
        });
      if (plan.remove) {
        await releaseMemberWork(
          tx,
          account_id,
          plan.userId,
          userOrigin(actor.userId),
        );
        await tx.auth_session.updateMany({
          where: { user_id: plan.userId, account_id },
          data: { account_id: null },
        });
      }
    });
  }
  async revoke(actor: Actor, id: string) {
    await prisma.$transaction(async (tx) => {
      await lockAccount(tx, actor.accountId);
      const sender = await admin(tx, actor);
      const result = await tx.account_invite.updateMany({
        where: {
          account_id: actor.accountId,
          id,
          status: "PENDING",
          ...(!sender.owner && { role: "USER" }),
        },
        data: { status: "REVOKED" },
      });
      if (!result.count) throw new BadRequestError("Invalid invitation");
    });
  }
  async preview(userId: string, token: string) {
    const row = await pending(prisma, userId, token);
    return { name: row.account.name, role: row.role };
  }
  async accept(userId: string, token: string) {
    return prisma.$transaction(async (tx) => {
      const invite = await pending(tx, userId, token, true);
      const { account_id, role } = invite;
      const claimed = await tx.account_invite.updateMany({
        where: {
          id: invite.id,
          status: "PENDING",
          expires_at: { gt: new Date() },
        },
        data: { status: "ACCEPTED" },
      });
      if (!claimed.count) throw new ConflictError("Invitation unavailable");
      const where = { account_id, user_id: userId };
      const prior = await tx.account_membership.findUnique({
        where: { account_id_user_id: where },
      });
      checkNewMember(!!prior && !prior.deleted_at);
      const member = await tx.account_membership.upsert({
        where: { account_id_user_id: where },
        create: { ...where, role },
        update: {
          role,
          is_owner: false,
          deleted_at: null,
          version: { increment: 1 },
        },
      });
      await tx.account_membership_feature.deleteMany({
        where: { account_id, membership_id: member.id },
      });
      if (role === "USER")
        await tx.account_membership_feature.createMany({
          data: normalizeSeatFeatures(invite.features.map((f) => f.key)).map(
            (key) => ({ account_id, membership_id: member.id, key }),
          ),
        });
      return { accountId: account_id };
    });
  }
}
