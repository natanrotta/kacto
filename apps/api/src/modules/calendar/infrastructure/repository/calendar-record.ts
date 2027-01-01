import type { Prisma } from "@generated/prisma/client";
import { hasModules } from "@core/database/account-features";
import { local, interval } from "../../domain/calendar";
import type { CalendarActor } from "../../domain/repository/calendar-repository.interface";
import type {
  CalendarCheckInput,
  CalendarEventDTO,
  CalendarStatus,
} from "@kacto/shared-types";
import { NotFoundError } from "@shared/error";

export const details = {
  member: {
    select: {
      deleted_at: true,
      user: { select: { name: true, deleted_at: true } },
    },
  },
  contact: { select: { name: true, email: true, deleted_at: true } },
  deal: { select: { deleted_at: true } },
} as const;
type RecordRow = Prisma.calendar_eventGetPayload<{ include: typeof details }>;
export const visible = (
  actor: CalendarActor,
): Prisma.calendar_eventWhereInput => ({
  account_id: actor.accountId,
  deleted_at: null,
  account: hasModules("CALENDAR"),
  ...(!actor.admin &&
    !actor.agentId && { OR: [{ user_id: null }, { user_id: actor.userId }] }),
});
export function editable(actor: CalendarActor, row: RecordRow) {
  return (
    actor.admin ||
    (actor.agentId
      ? row.agent_id === actor.agentId
      : !!actor.userId && actor.userId === row.creator_id)
  );
}
export function present(
  actor: CalendarActor,
  row: RecordRow,
): CalendarEventDTO {
  const date = local(row.starts_at);
  const contact =
    actor.contacts && row.contact && !row.contact.deleted_at
      ? row.contact
      : null;
  return {
    id: row.id,
    title: row.title,
    color: row.color,
    day: date.slice(0, 10),
    start: date.slice(11),
    duration: (row.ends_at.getTime() - row.starts_at.getTime()) / 60000,
    userId: row.user_id,
    userName:
      row.member && !row.member.deleted_at && !row.member.user.deleted_at
        ? row.member.user.name
        : null,
    contactId: contact ? row.contact_id : null,
    contactName: contact?.name ?? null,
    hasEmail: !!contact?.email,
    dealId:
      actor.pipeline && row.deal && !row.deal.deleted_at ? row.deal_id : null,
    version: row.version,
    editable: editable(actor, row),
    status: row.status as CalendarStatus,
    invited: !!row.invite_hash && !!contact,
  };
}
export const eligible = (
  account_id: string,
): Prisma.account_membershipWhereInput => ({
  account_id,
  deleted_at: null,
  user: { deleted_at: null, status: "ACTIVE" },
  account: hasModules("CALENDAR"),
  OR: [{ role: "ADMIN" }, { features: { some: { key: "CALENDAR" } } }],
});
export async function getMember(
  tx: Prisma.TransactionClient,
  account_id: string,
  user_id: string,
) {
  const member = await tx.account_membership.findFirst({
    where: { ...eligible(account_id), user_id },
    select: { user: { select: { name: true } } },
  });
  if (!member) throw new NotFoundError();
  return member.user.name;
}
export async function conflicts(
  tx: Prisma.TransactionClient,
  account_id: string,
  input: CalendarCheckInput,
) {
  const { starts_at, ends_at } = interval(input);
  const common = {
    account_id,
    deleted_at: null,
    status: { not: "cancelled" },
    starts_at: { lt: ends_at },
    ends_at: { gt: starts_at },
    ...(input.eventId && { id: { not: input.eventId } }),
  };
  const occupied =
    input.userId &&
    (await tx.calendar_event.findFirst({
      where: { ...common, user_id: input.userId },
      select: { id: true },
    }));
  const contactBusy =
    input.userId &&
    input.contactId &&
    (await tx.calendar_event.findFirst({
      where: {
        ...common,
        contact_id: input.contactId,
        contact: { deleted_at: null },
        user_id: { not: input.userId },
      },
      select: { id: true },
    }));
  return { occupied: !!occupied, contactBusy: !!contactBusy };
}
