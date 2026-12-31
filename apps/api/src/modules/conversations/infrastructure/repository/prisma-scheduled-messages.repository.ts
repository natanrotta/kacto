import type {
  AccountScheduleWindow,
  ScheduleWindow,
  OpenSummary,
} from "@modules/conversations/domain/repository/scheduled-messages-repository.interface";
import { checkOperation } from "@modules/ai-actions/infrastructure/repository/check-operation";
import { ForbiddenError } from "@shared/error";
import type { PlatformFeature } from "@kacto/shared-types";
import { activeDevice } from "@core/database/account-features";
import { tellScheduledMessages } from "@core/database/scheduled-message-events";
import { randomUUID } from "node:crypto";
import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { Prisma } from "@generated/prisma/client";
import {
  type ChangeOrigin,
  SYSTEM_ORIGIN,
} from "@modules/activity/domain/value-object/actor";
import { ScheduledMessage } from "@modules/conversations/domain/entity/scheduled-message.entity";
import type {
  CreateScheduledMessageData,
  IScheduledMessagesRepository,
  ScheduledMessageClaim,
  ScheduledMessageOutcome,
  UpdateScheduledMessageData,
  UpdateScheduledMessageResult,
} from "@modules/conversations/domain/repository/scheduled-messages-repository.interface";
import { SCHEDULED_MESSAGE_LEASE_MS } from "@modules/conversations/domain/value-object/scheduled-message-status";
import { ErrorCodes } from "@shared/error/error-codes";

const withAuthor = (accountId: string) =>
  ({
    created_by: {
      select: {
        id: true,
        name: true,
        deleted_at: true,
        memberships: {
          select: { id: true },
          where: { account_id: accountId, deleted_at: null },
        },
      },
    },
    agent: { select: { id: true, name: true, color: true } },
  }) satisfies Prisma.scheduled_messageInclude;

type Row = Prisma.scheduled_messageGetPayload<{
  include: ReturnType<typeof withAuthor>;
}>;

const toEntity = (row: Row): ScheduledMessage =>
  new ScheduledMessage({
    id: row.id,
    accountId: row.account_id,
    chatId: row.chat_id,
    deviceId: row.device_id,
    // The database keeps exactly one of the two.
    author: row.agent
      ? { type: "agent", ...row.agent }
      : {
          type: "user",
          id: row.created_by!.id,
          name:
            row.created_by?.memberships.length && !row.created_by.deleted_at
              ? row.created_by.name
              : "—",
        },
    cancelOnReply: row.cancel_on_reply,
    body: row.body,
    scheduledAt: row.scheduled_at,
    status: row.status,
    messageId: row.message_id,
    error: row.error,
    claimedAt: row.claimed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

const run = async <T>(work: () => Promise<T>): Promise<T> => {
  try {
    return await work();
  } catch (error) {
    throw mapPrismaError(error);
  }
};

/** The account may send it now. */
const enabled = (
  ...more: PlatformFeature[]
): Prisma.scheduled_messageWhereInput => ({
  chat: { device: activeDevice("INBOX", "SCHEDULED_MESSAGES", ...more) },
});
/** No job is sending it: never claimed, or its lease ran out. */
const notBeingSent = (now: Date): Prisma.scheduled_messageWhereInput => ({
  OR: [
    { claimed_at: null },
    {
      claimed_at: { lte: new Date(now.getTime() - SCHEDULED_MESSAGE_LEASE_MS) },
    },
  ],
});

/** Serializes the writes that count a chat's waiting messages, until the
 *  commit. Other chats are not held. */
const lockSchedule = (
  tx: Prisma.TransactionClient,
  chatId: string,
): Promise<unknown> =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`scheduled-message:${chatId}`}, 0))`;

const liveChat = async (
  tx: Prisma.TransactionClient,
  accountId: string,
  chatId: string,
) => {
  const rows = await tx.$queryRaw<
    unknown[]
  >`SELECT c.id FROM chat c JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
   WHERE c.id=${chatId} AND c.account_id=${accountId} AND c.deleted_at IS NULL AND d.deleted_at IS NULL FOR SHARE OF c,d`;
  return rows.length > 0;
};

const countWaiting = (
  tx: Prisma.TransactionClient,
  accountId: string,
  chatId: string,
  exceptId?: string,
): Promise<number> =>
  tx.scheduled_message.count({
    where: {
      account_id: accountId,
      chat_id: chatId,
      status: "SCHEDULED",
      ...(exceptId !== undefined && { id: { not: exceptId } }),
    },
  });

/** The seat of the member who scheduled it, held until the commit: a revoked
 *  one must not send, not even when the job restarts after a lost send. */
const seatHolds = async (
  tx: Prisma.TransactionClient,
  id: string,
): Promise<boolean> => {
  const seats = await tx.$queryRaw<{ id: string }[]>`
    SELECT m.id FROM scheduled_message s
    JOIN device d ON d.id=s.device_id AND d.account_id=s.account_id
    JOIN account_membership m ON m.user_id=s.created_by_user_id AND m.account_id=s.account_id
    JOIN "user" u ON u.id=m.user_id
    WHERE s.id=${id} AND m.deleted_at IS NULL
      AND u.status='ACTIVE' AND u.deleted_at IS NULL
      AND (m.role='ADMIN' OR NOT EXISTS (
        SELECT 1 FROM unnest(ARRAY['INBOX','SCHEDULED_MESSAGES',
          CASE WHEN d.type='WHATSAPP' THEN 'WHATSAPP_QR' ELSE d.type::text END]) AS required(key)
        WHERE NOT EXISTS (SELECT 1 FROM account_membership_feature f
          WHERE f.account_id=m.account_id AND f.membership_id=m.id AND f.key=required.key)
      ))
    FOR SHARE OF m`;
  return seats.length > 0;
};

@injectable()
export class PrismaScheduledMessagesRepository implements IScheduledMessagesRepository {
  create(
    data: CreateScheduledMessageData,
    maxPerChat: number,
  ): Promise<ScheduledMessage | null> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const { accountId } = data;
        if (!(await liveChat(tx, accountId, data.chatId))) return null;
        await lockSchedule(tx, data.chatId);
        const waiting = await countWaiting(tx, data.accountId, data.chatId);
        if (waiting >= maxPerChat) return null;
        const row = await tx.scheduled_message.create({
          data: {
            account_id: data.accountId,
            chat_id: data.chatId,
            device_id: data.deviceId,
            ...(data.author.type === "agent"
              ? { created_by_agent_id: data.author.agentId }
              : { created_by_user_id: data.author.userId }),
            ai_action_id: data.aiActionId ?? null,
            body: data.body,
            scheduled_at: data.scheduledAt,
            cancel_on_reply: data.cancelOnReply,
          },
          include: withAuthor(accountId),
        });
        return toEntity(row);
      }),
    );
  }

  findById(accountId: string, id: string): Promise<ScheduledMessage | null> {
    return run(async () => {
      const row = await prisma.scheduled_message.findFirst({
        where: { id, account_id: accountId },
        include: withAuthor(accountId),
      });
      return row ? toEntity(row) : null;
    });
  }

  openSummary(accountId: string, chatId: string): Promise<OpenSummary> {
    return run(async () => {
      const counts = await prisma.scheduled_message.groupBy({
        by: ["status"],
        where: {
          account_id: accountId,
          chat_id: chatId,
          status: { in: ["SCHEDULED", "FAILED", "PAUSED"] },
        },
        _count: { _all: true },
        _min: { scheduled_at: true },
      });
      const waiting = counts.find((row) => row.status === "SCHEDULED");
      return {
        waiting: waiting?._count._all ?? 0,
        ...(counts.some((r) => r.status === "PAUSED")
          ? { paused: counts.find((r) => r.status === "PAUSED")!._count._all }
          : {}),
        failed: counts.find((row) => row.status === "FAILED")?._count._all ?? 0,
        nextAt: waiting?._min.scheduled_at?.toISOString() ?? null,
      };
    });
  }
  listOpenByAccount(
    accountId: string,
    deviceIds: readonly string[] | undefined,
    { take, after, search, from, to }: AccountScheduleWindow,
  ) {
    return run(async () => {
      const match = {
        contains: search?.replace(/[\\%_]/g, "\\$&") ?? "",
        mode: "insensitive" as const,
      };
      const rows = await prisma.scheduled_message.findMany({
        where: {
          account_id: accountId,
          ...(search && {
            AND: [
              {
                OR: [
                  { body: match },
                  { chat: { name: match } },
                  { chat: { contact: { name: match } } },
                  { chat: { device: { name: match } } },
                ],
              },
            ],
          }),
          ...((from || to) && {
            scheduled_at: {
              ...(from && { gte: from }),
              ...(to && { lte: to }),
            },
          }),
          ...(deviceIds && { device_id: { in: [...deviceIds] } }),
          status: { in: ["SCHEDULED", "FAILED", "PAUSED"] },
          chat: { deleted_at: null },
          ...(after && {
            OR: [
              { scheduled_at: { gt: after.at } },
              { scheduled_at: after.at, id: { gt: after.id } },
            ],
          }),
        },
        include: {
          ...withAuthor(accountId),
          chat: {
            select: {
              name: true,
              type: true,
              contact: { select: { name: true } },
              device: { select: { name: true } },
            },
          },
        },
        orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
        take,
      });
      return rows.map((row) => ({
        message: toEntity(row),
        chatName: row.chat.contact?.name ?? row.chat.name,
        deviceName: row.chat.device.name,
        channel: row.chat.type,
      }));
    });
  }
  listOpenByChat(
    accountId: string,
    chatId: string,
    { take, after, waitingOnly }: ScheduleWindow = { take: 21 },
  ): Promise<ScheduledMessage[]> {
    return run(async () => {
      const rows = await prisma.scheduled_message.findMany({
        where: {
          account_id: accountId,
          chat_id: chatId,
          chat: { deleted_at: null },
          status: waitingOnly
            ? "SCHEDULED"
            : { in: ["SCHEDULED", "FAILED", "PAUSED"] },
          ...(after && {
            OR: [
              { scheduled_at: { gt: after.at } },
              { scheduled_at: after.at, id: { gt: after.id } },
            ],
          }),
        },
        include: withAuthor(accountId),
        orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
        take,
      });
      return rows.map(toEntity);
    });
  }

  listWaitingByAgent(
    accountId: string,
    agentId: string,
    limit: number,
  ): Promise<ScheduledMessage[]> {
    return run(async () => {
      const rows = await prisma.scheduled_message.findMany({
        where: {
          account_id: accountId,
          created_by_agent_id: agentId,
          status: "SCHEDULED",
          chat: { deleted_at: null },
        },
        include: withAuthor(accountId),
        orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
        take: limit,
      });
      return rows.map(toEntity);
    });
  }

  update(
    accountId: string,
    id: string,
    data: UpdateScheduledMessageData,
    maxPerChat: number,
    now: Date,
  ): Promise<UpdateScheduledMessageResult> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const current = await tx.scheduled_message.findFirst({
          where: { id, account_id: accountId },
        });
        if (!current || !(await liveChat(tx, accountId, current.chat_id)))
          return "not_found";
        if (
          current.status === "PAUSED" &&
          (!data.scheduledAt ||
            data.scheduledAt <= now ||
            data.scheduledAt.getTime() === current.scheduled_at.getTime())
        )
          return "not_editable";
        await lockSchedule(tx, current.chat_id);
        // A failed one goes back to waiting: it counts for the cap again.
        const others = await countWaiting(tx, accountId, current.chat_id, id);
        if (others >= maxPerChat) return "limit_reached";
        const { count } = await tx.scheduled_message.updateMany({
          where: {
            id,
            account_id: accountId,
            status:
              current.status === "PAUSED"
                ? "PAUSED"
                : { in: ["SCHEDULED", "FAILED"] },
            chat_id: current.chat_id,
            interrupted_at: null,
            updated_at: current.updated_at,
            ...notBeingSent(now),
          },
          data: {
            ...(data.body !== undefined && { body: data.body }),
            ...(data.scheduledAt !== undefined && {
              scheduled_at: data.scheduledAt,
            }),
            ...(data.cancelOnReply !== undefined && {
              cancel_on_reply: data.cancelOnReply,
            }),
            status: "SCHEDULED",
            error: null,
            claimed_at: null,
          },
        });
        if (count === 0) return "not_editable";
        const row = await tx.scheduled_message.findFirst({
          where: { id, account_id: accountId },
          include: withAuthor(accountId),
        });
        if (!row) return "not_found";
        return toEntity(row);
      }),
    );
  }

  cancel(
    accountId: string,
    id: string,
    now: Date,
    origin: ChangeOrigin | null,
  ): Promise<boolean> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const [parent] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT c.id FROM scheduled_message s JOIN chat c ON c.id=s.chat_id AND c.account_id=s.account_id
          WHERE s.account_id=${accountId} AND s.id=${id} AND c.deleted_at IS NULL FOR SHARE OF c`;
        if (!parent) return false;
        const cancelFrom = (status: "SCHEDULED" | "FAILED" | "PAUSED") =>
          tx.scheduled_message.updateManyAndReturn({
            where: {
              id,
              account_id: accountId,
              status,
              chat_id: parent.id,
              interrupted_at: null,
              ...notBeingSent(now),
            },
            data: {
              status: "CANCELED",
              error: null,
              claimed_at: null,
              deleted_at: now,
              deletion_id: randomUUID(),
            },
          });
        const [waiting] = await cancelFrom("SCHEDULED");
        const row =
          waiting ??
          (await cancelFrom("FAILED"))[0] ??
          (await cancelFrom("PAUSED"))[0];
        if (!row) return false;
        // That one failed was told when it did: taking it off is only tidying.
        if (waiting && origin) {
          await tellScheduledMessages(
            tx,
            accountId,
            [id],
            { type: "scheduled_message.canceled", reason: "canceled" },
            origin,
          );
        }
        return true;
      }),
    );
  }

  claimDueInternal(
    id: string,
    scheduledAt: Date,
    now: Date,
  ): Promise<ScheduledMessageClaim> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const due = {
          id,
          status: "SCHEDULED",
          scheduled_at: scheduledAt,
        } as const;
        const found = await tx.scheduled_message.findFirst({ where: due });
        if (!found) return null;
        const accountId = found.account_id;
        if (found.interrupted_at) {
          const cutoff =
            found.claimed_at &&
            new Date(found.claimed_at.getTime() + SCHEDULED_MESSAGE_LEASE_MS);
          if (cutoff && cutoff > now) return { busyUntil: cutoff };
          await this.settle(
            tx,
            id,
            {
              ...due,
              interrupted_at: found.interrupted_at,
              claimed_at: found.claimed_at,
            },
            { status: "CANCELED" },
          );
          return null;
        }
        // Before the claim: who removes a member holds the seat and then
        // writes here.
        const refused = await this.refusalOf(tx, found);
        const free = { ...due, interrupted_at: null, ...notBeingSent(now) };
        if (refused) {
          const outcome = { status: "FAILED", error: refused } as const;
          if (await this.settle(tx, id, free, outcome)) return { refused };
        } else {
          const { count } = await tx.scheduled_message.updateMany({
            where: free,
            data: { claimed_at: now },
          });
          if (count === 1) {
            const row = await tx.scheduled_message.findFirst({
              where: due,
              include: withAuthor(accountId),
            });
            return row ? { message: toEntity(row) } : null;
          }
        }
        const busy = await tx.scheduled_message.findFirst({
          where: due,
          include: withAuthor(accountId),
        });
        // Its lease ran out between the two statements: look again at once.
        return busy
          ? { busyUntil: toEntity(busy).busyUntil(now) ?? now }
          : null;
      }),
    );
  }

  private async refusalOf(
    tx: Prisma.TransactionClient,
    {
      id,
      created_by_agent_id: agentId,
      account_id: accountId,
      chat_id: chatId,
      ai_action_id: actionId,
    }: Pick<
      Row,
      "id" | "created_by_agent_id" | "account_id" | "chat_id" | "ai_action_id"
    >,
  ): Promise<string | null> {
    const modules: PlatformFeature[] = agentId ? ["AI_ACTIONS", "MCP"] : [];
    const isEnabled = await tx.scheduled_message.count({
      where: { id, ...enabled(...modules) },
    });
    if (isEnabled === 0) return ErrorCodes.SCHEDULED_MESSAGE_MODULE_OFF;
    if (agentId) {
      const action = actionId
        ? await tx.ai_action.findFirst({
            where: {
              id: actionId,
              account_id: accountId,
              agent_id: agentId,
              chat_id: chatId,
            },
            select: { work_id: true },
          })
        : null;
      try {
        // Delivery may be much later than work_done. A newer message, transfer or rule change cancels it.
        await checkOperation(
          {
            accountId,
            agentId,
            chatId,
            workId: action?.work_id ?? null,
            kind: "schedule_message",
            approved: true,
          },
          tx,
        );
      } catch (error) {
        if (error instanceof ForbiddenError)
          return ErrorCodes.AGENT_NOT_ASSIGNEE;
        throw error;
      }
      return null;
    }
    if (await seatHolds(tx, id)) return null;
    return "MEMBERSHIP_REVOKED";
  }

  settleInternal(
    id: string,
    claimedAt: Date,
    outcome: ScheduledMessageOutcome,
    expectedChatId?: string,
  ): Promise<void | "moved"> {
    return run(() =>
      prisma.$transaction(async (tx) => {
        const checkChat =
          outcome.status === "CANCELED" && expectedChatId !== undefined;
        const claim = { status: "SCHEDULED" as const, claimed_at: claimedAt };
        const settled = await this.settle(
          tx,
          id,
          { ...claim, ...(checkChat && { chat_id: expectedChatId }) },
          outcome,
        );
        // A LID reconciliation can move the row while the worker looks up
        // the old chat. Only release this exact lease and recheck on claim.
        if (!settled && checkChat) {
          const released = await tx.scheduled_message.updateMany({
            where: { id, ...claim, chat_id: { not: expectedChatId } },
            data: { claimed_at: null },
          });
          if (released.count) return "moved" as const;
        }
        return undefined;
      }),
    );
  }

  private async settle(
    tx: Prisma.TransactionClient,
    id: string,
    where: Prisma.scheduled_messageWhereInput,
    outcome: ScheduledMessageOutcome,
  ): Promise<boolean> {
    const settled = await tx.scheduled_message.updateManyAndReturn({
      where: { ...where, id },
      data: {
        status: outcome.status,
        message_id: outcome.status === "SENT" ? outcome.messageId : null,
        error: outcome.status === "FAILED" ? outcome.error : null,
        interrupted_at: null,
        claimed_at: null,
      },
      select: { account_id: true },
    });
    const [row] = settled;
    if (!row) return false;
    await tellScheduledMessages(
      tx,
      row.account_id,
      [id],
      outcome.status === "SENT"
        ? { type: "scheduled_message.sent", messageId: outcome.messageId }
        : outcome.status === "FAILED"
          ? { type: "scheduled_message.failed", reason: outcome.error }
          : { type: "scheduled_message.canceled", reason: "chat_deleted" },
      SYSTEM_ORIGIN,
    );
    return true;
  }

  pendingInternal(
    limit: number,
    after?: { id: string; scheduledAt: Date },
  ): Promise<{ accountId: string; id: string; scheduledAt: Date }[]> {
    return run(async () => {
      const rows = await prisma.scheduled_message.findMany({
        where: {
          status: "SCHEDULED",
          ...(after && {
            OR: [
              { scheduled_at: { gt: after.scheduledAt } },
              { scheduled_at: after.scheduledAt, id: { gt: after.id } },
            ],
          }),
        },
        select: { account_id: true, id: true, scheduled_at: true },
        orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
        take: limit,
      });
      return rows.map((row) => ({
        accountId: row.account_id,
        id: row.id,
        scheduledAt: row.scheduled_at,
      }));
    });
  }
}
