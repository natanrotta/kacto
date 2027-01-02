import { prisma } from "@core/database/prisma/prisma-client";
import { hasModules, requireChannel } from "@core/database/account-features";
import { lockMember, lockAssignee } from "@core/database/active-member";
import { startTransaction } from "@core/database/transaction";
import { storeMail } from "@core/database/mail-outbox";
import {
  mapPrismaError,
  sqlStateOf,
} from "@core/database/prisma/prisma-error-mapper";
import type { Prisma } from "@generated/prisma/client";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
  ErrorCodes,
} from "@shared/error";
import {
  decodeCursor,
  encodeCursor,
  cursorScope,
  scopedCursor,
} from "@shared/util/page-cursor";
import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import type {
  CalendarEventInput,
  CalendarAvailabilityInput,
  CalendarCheckInput,
  CalendarListInput,
  CalendarSettingsInput,
} from "@kacto/shared-types";
import type {
  CalendarActor,
  CalendarRepository,
  MakeInvitation,
} from "../../domain/repository/calendar-repository.interface";
import {
  interval,
  DEFAULT_HOURS,
  instant,
  nextDay,
  LOOKAHEAD,
} from "../../domain/calendar";
import { HoursSchema } from "../../application/dto/calendar.dto";
import { digest } from "../../application/service/calendar-invite";
import {
  details,
  visible,
  eligible,
  editable,
  getMember,
  present,
  conflicts,
} from "./calendar-record";

const occupied = () =>
  new ConflictError("Already booked", undefined, ErrorCodes.CALENDAR_OCCUPIED);
const changed = () =>
  new ConflictError("Event changed", undefined, ErrorCodes.CALENDAR_CHANGED);
const pageSize = 200;
const invalidInvite = () =>
  new BadRequestError(
    "Missing recipient or invalid time",
    undefined,
    ErrorCodes.CALENDAR_EMAIL_REQUIRED,
  );
async function requireWriter(
  tx: Prisma.TransactionClient,
  actor: CalendarActor,
) {
  const account_id = actor.accountId;
  await requireChannel(tx, account_id, "CALENDAR");
  if (actor.agentId) {
    if (
      !(await lockAssignee(tx, account_id, {
        type: "agent",
        agentId: actor.agentId,
      }))
    )
      throw new ForbiddenError();
  } else {
    if (!actor.userId || !(await lockMember(tx, account_id, actor.userId)))
      throw new ForbiddenError();
    const seat = await tx.account_membership.findFirst({
      where: { ...eligible(account_id), user_id: actor.userId },
      select: { role: true, features: { select: { key: true } } },
    });
    if (
      !seat ||
      (seat.role !== "ADMIN" &&
        (actor.admin ||
          (actor.contacts &&
            !seat.features.some((f) => f.key === "CONTACTS")) ||
          (actor.pipeline && !seat.features.some((f) => f.key === "PIPELINE"))))
    )
      throw new ForbiddenError();
  }
}

export class PrismaCalendarRepository implements CalendarRepository {
  async members(actor: CalendarActor, cursor?: string) {
    const rows = await prisma.account_membership.findMany({
      where: {
        ...eligible(actor.accountId),
        ...(!actor.admin && !actor.agentId && { user_id: actor.userId! }),
        ...(cursor && { id: { gt: cursor } }),
      },
      orderBy: { id: "asc" },
      take: pageSize + 1,
      select: { id: true, user_id: true, user: { select: { name: true } } },
    });
    const hours = await prisma.calendar_hours.findMany({
      where: {
        account_id: actor.accountId,
        scope: { in: rows.slice(0, pageSize).map((r) => r.user_id) },
      },
      take: pageSize,
      select: { scope: true, hours: true },
    });
    const defaults = new Map(
      hours.map((item) => [item.scope, HoursSchema.parse(item.hours).duration]),
    );
    return {
      members: rows.slice(0, pageSize).map((r) => ({
        id: r.user_id,
        name: r.user.name,
        duration: defaults.get(r.user_id),
      })),
      nextCursor: rows.length > pageSize ? rows[pageSize - 1]!.id : null,
    };
  }
  async invitationRecipient(actor: CalendarActor, id: string) {
    if (!actor.contacts || !actor.agentId) throw new ForbiddenError();
    const row = await prisma.calendar_event.findFirst({
      where: {
        ...visible(actor),
        id,
        agent_id: actor.agentId,
        status: "scheduled",
        starts_at: { gt: new Date() },
        contact: { deleted_at: null },
      },
      select: { contact: { select: { email: true } } },
    });
    if (!row?.contact?.email) throw invalidInvite();
    return row.contact.email;
  }
  async get(actor: CalendarActor, id: string) {
    const row = await prisma.calendar_event.findFirst({
      where: { ...visible(actor), id },
      include: details,
    });
    if (!row) throw new NotFoundError();
    return present(actor, row);
  }
  async list(actor: CalendarActor, input: CalendarListInput) {
    const { cursor, ...filter } = input;
    const key = scopedCursor(
      cursorScope(
        "calendar",
        actor.accountId,
        actor.userId,
        actor.agentId,
        filter,
      ),
    );
    const after = cursor ? decodeCursor(key.decode(cursor)) : null;
    const range = "from" in input ? input : undefined;
    const limit = range ? pageSize : INFINITE_PAGE_SIZE;
    const order = range ? "asc" : "desc";
    const compare = range ? "gt" : "lt";
    const calendars: Prisma.calendar_eventWhereInput[] = [];
    if (range?.account ?? !actor.admin) calendars.push({ user_id: null });
    if (range?.team && (actor.admin || actor.agentId))
      calendars.push({ user_id: { not: null } });
    else if (range?.userIds) calendars.push({ user_id: { in: range.userIds } });
    else if (actor.userId) calendars.push({ user_id: actor.userId });
    else if (actor.agentId) calendars.push({ user_id: { not: null } });
    const rows = await prisma.calendar_event.findMany({
      where: {
        ...visible(actor),
        ...(range && {
          starts_at: {
            gte: instant(range.from),
            lt: instant(nextDay(range.to)),
          },
        }),
        ...(input.contactId && {
          contact_id: input.contactId,
          contact: { deleted_at: null },
        }),
        AND: [
          { OR: calendars },
          ...(after
            ? [
                {
                  OR: [
                    { starts_at: { [compare]: after.at } },
                    { starts_at: after.at, id: { [compare]: after.id } },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ starts_at: order }, { id: order }],
      take: limit + 1,
      include: details,
    });
    const last = rows[limit - 1];
    return {
      events: rows.slice(0, limit).map((r) => present(actor, r)),
      nextCursor:
        rows.length > limit && last
          ? key.encode(encodeCursor({ id: last.id, at: last.starts_at }))
          : null,
    };
  }
  async settings(account_id: string, userId: string) {
    const rows = await prisma.calendar_hours.findMany({
      where: { account_id, scope: { in: ["account", userId] } },
      take: 2,
    });
    const read = (scope: string) =>
      HoursSchema.nullable().parse(
        rows.find((r) => r.scope === scope)?.hours ?? null,
      );
    return {
      account: read("account") ?? DEFAULT_HOURS,
      personal: read(userId),
    };
  }
  async configure(
    account_id: string,
    scope: string,
    { hours }: CalendarSettingsInput,
  ) {
    if (hours) {
      const data = {
        hours: {
          duration: hours.duration,
          windows: hours.windows.map((w) => ({ ...w })),
        },
      };
      await prisma.calendar_hours.upsert({
        where: { account_id_scope: { account_id, scope } },
        create: { account_id, scope, ...data },
        update: data,
      });
    } else
      await prisma.calendar_hours.deleteMany({ where: { account_id, scope } });
  }
  async booked(actor: CalendarActor, input: CalendarAvailabilityInput) {
    await getMember(prisma, actor.accountId, input.userId);
    if (input.eventId && !(await this.get(actor, input.eventId)).editable)
      throw new ForbiddenError();
    // Exclusive, positive, whole-minute bookings bound this time window.
    return prisma.calendar_event.findMany({
      where: {
        account_id: actor.accountId,
        user_id: input.userId,
        deleted_at: null,
        status: { not: "cancelled" },
        ...(input.eventId && { id: { not: input.eventId } }),
        starts_at: {
          gte: instant(input.day),
          lt: instant(nextDay(input.day, LOOKAHEAD + 1)),
        },
      },
      select: { starts_at: true, ends_at: true },
      take: (LOOKAHEAD + 1) * 1440,
    });
  }
  async check(actor: CalendarActor, input: CalendarCheckInput) {
    if (input.eventId && !(await this.get(actor, input.eventId)).editable)
      throw new ForbiddenError();
    const userName = input.userId
      ? await getMember(prisma, actor.accountId, input.userId)
      : null;
    const result = await conflicts(prisma, actor.accountId, input);
    return actor.agentId ? { ...result, userName } : result;
  }
  async save(
    actor: CalendarActor,
    input: CalendarEventInput,
    id?: string,
    invite?: MakeInvitation,
  ) {
    const account_id = actor.accountId;
    try {
      return await startTransaction(async (tx) => {
        await requireWriter(tx, actor);
        const prior = id
          ? await tx.calendar_event.findFirst({
              where: { ...visible(actor), id },
              include: details,
            })
          : null;
        if (id && !prior) throw new NotFoundError();
        if (prior && !editable(actor, prior)) throw new ForbiddenError();
        if (prior && input.version !== prior.version) throw changed();
        const user_id = input.userId;
        if (
          user_id &&
          user_id !== actor.userId &&
          !(await lockMember(tx, account_id, user_id))
        )
          throw new NotFoundError();
        const owner = user_id ? await getMember(tx, account_id, user_id) : null;
        const contact_id = actor.contacts
          ? (input.contactId ?? null)
          : (prior?.contact_id ?? null);
        if (actor.agentId && prior?.deal_id && !actor.pipeline)
          throw new ForbiddenError();
        const deal_id = actor.pipeline
          ? (input.dealId ?? null)
          : contact_id === prior?.contact_id
            ? prior.deal_id
            : null;
        // Serialize bookings for this contact so even simultaneous saves on different
        // calendars warn the second user. Also fence merges and address changes.
        const [contact] =
          contact_id && actor.contacts
            ? await tx.$queryRaw<
                { email: string | null }[]
              >`SELECT email FROM contact WHERE account_id=${account_id} AND id=${contact_id} AND deleted_at IS NULL FOR NO KEY UPDATE`
            : [];
        if (contact_id && actor.contacts && !contact) throw new NotFoundError();
        if (
          deal_id &&
          actor.pipeline &&
          (!contact_id ||
            !(await tx.deal.findFirst({
              where: {
                id: deal_id,
                contact_id,
                account_id,
                deleted_at: null,
                ...(actor.agentId && { assignee_agent_id: actor.agentId }),
              },
              select: { id: true },
            })))
        )
          throw new NotFoundError();
        const { starts_at, ends_at } = interval(input);
        const { occupied: busy, contactBusy } = await conflicts(
          tx,
          account_id,
          { ...input, eventId: id },
        );
        if (input.status !== "cancelled" && busy) throw occupied();
        if (
          invite &&
          (!contact?.email ||
            input.status !== "scheduled" ||
            starts_at <= new Date())
        )
          throw invalidInvite();
        const company = invite
          ? await tx.account.findFirst({
              where: { id: account_id, ...hasModules("CALENDAR", "CONTACTS") },
              select: { name: true },
            })
          : null;
        if (invite && !company) throw new ForbiddenError();
        const invitation =
          invite && contact?.email && company
            ? invite(contact.email, company.name, owner)
            : undefined;
        const same =
          prior &&
          prior.status === input.status &&
          prior.starts_at.getTime() === starts_at.getTime() &&
          prior.ends_at.getTime() === ends_at.getTime() &&
          prior.contact_id === contact_id &&
          prior.user_id === user_id &&
          prior.title === input.title;
        const data = {
          title: input.title,
          color: input.color,
          user_id,
          contact_id,
          deal_id,
          starts_at,
          ends_at,
          status: input.status,
          ...((invitation || !same) && {
            invite_hash: invitation?.hash ?? null,
            invite_email_hash: invitation?.emailHash ?? null,
            mail_id: invitation?.intent?.id ?? null,
          }),
        };
        if (prior) {
          const saved = await tx.calendar_event.updateMany({
            where: {
              account_id,
              id: prior.id,
              deleted_at: null,
              version: prior.version,
            },
            data: { ...data, version: { increment: 1 } },
          });
          if (!saved.count) throw changed();
        }
        const row = prior
          ? await tx.calendar_event.findFirstOrThrow({
              where: { account_id, id: prior.id, deleted_at: null },
              include: details,
            })
          : await tx.calendar_event.create({
              data: {
                account_id,
                ...data,
                creator_id: actor.userId,
                agent_id: actor.agentId ?? null,
              },
              include: details,
            });
        if (invitation?.intent)
          await storeMail(tx, "calendar", row.id, starts_at, invitation.intent);
        return { event: present(actor, row), contactBusy, invitation };
      });
    } catch (error) {
      if (
        sqlStateOf(error) === "23P01" ||
        (error instanceof Error &&
          error.message.includes("calendar_personal_overlap"))
      )
        throw occupied();
      throw mapPrismaError(error);
    }
  }
  async remove(actor: CalendarActor, id: string, version: number) {
    await startTransaction(async (tx) => {
      await requireWriter(tx, actor);
      const prior = await tx.calendar_event.findFirst({
        where: { ...visible(actor), id },
        include: details,
      });
      if (!prior) throw new NotFoundError();
      if (!editable(actor, prior)) throw new ForbiddenError();
      if (version !== prior.version) throw changed();
      const removed = await tx.calendar_event.updateMany({
        where: {
          account_id: actor.accountId,
          id,
          version: prior.version,
          deleted_at: null,
        },
        data: {
          deleted_at: new Date(),
          version: { increment: 1 },
          invite_hash: null,
          invite_email_hash: null,
          mail_id: null,
        },
      });
      if (!removed.count) throw changed();
    });
  }
  async confirmInternal(hash: string) {
    // The unguessable invitation is the only authority. Never expose the record.
    const where = {
      invite_hash: hash,
      deleted_at: null,
      status: "scheduled",
      starts_at: { gt: new Date() },
      account: hasModules("CALENDAR", "CONTACTS"),
      contact: { deleted_at: null },
    };
    const row = await prisma.calendar_event.findFirst({
      where,
      select: {
        id: true,
        account_id: true,
        invite_email_hash: true,
        contact: { select: { email: true } },
      },
    });
    const email = row?.contact?.email;
    if (!row || !email || row.invite_email_hash !== digest(email)) return false;
    const result = await prisma.calendar_event.updateMany({
      where: {
        ...where,
        account_id: row.account_id,
        id: row.id,
        contact: { deleted_at: null, email },
      },
      data: {
        status: "confirmed",
        version: { increment: 1 },
        invite_hash: null,
        invite_email_hash: null,
        mail_id: null,
      },
    });
    return result.count === 1;
  }
}
