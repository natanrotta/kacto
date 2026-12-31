import type { AssigneeDTO, DeviceType } from "@kacto/shared-types";
import type { Prisma } from "@generated/prisma/client";
import {
  type AssigneeTarget,
  type ChangeOrigin,
  inBatch,
} from "@modules/activity/domain/value-object/actor";
import { assignedPayload } from "@modules/activity/domain/value-object/assignment";
import { appendAccountEvents } from "./append-account-event";

export const RELEASE_BATCH = 500;
type Holder = NonNullable<AssigneeTarget>;

const columnOf = (holder: Holder) =>
  holder.type === "agent"
    ? { assignee_agent_id: holder.agentId }
    : { assignee_user_id: holder.userId };

/** Who the target is, by the name of now. One deleted keeps its name: what it
 *  had is told as leaving it. */
export async function assigneeSnapshot(
  tx: Prisma.TransactionClient,
  accountId: string,
  target: AssigneeTarget,
): Promise<AssigneeDTO | null> {
  if (!target) return null;
  if (target.type === "agent") {
    const agent = await tx.agent.findFirst({
      where: { id: target.agentId, account_id: accountId },
      select: { id: true, name: true, color: true },
    });
    return agent && { type: "agent", ...agent };
  }
  const user = await tx.user.findUnique({
    where: { id: target.userId },
    select: { id: true, name: true },
  });
  return user && { type: "user", ...user };
}

/** The deals of somebody who left are with nobody, each with its event. */
export async function releaseDeals(
  tx: Prisma.TransactionClient,
  accounts: string | string[],
  holder: Holder,
  origin: ChangeOrigin | Map<string, ChangeOrigin>,
  where: Prisma.dealWhereInput = {},
): Promise<number> {
  const ids = Array.isArray(accounts) ? accounts : [accounts];
  if (!ids.length) return 0;
  const batch = origin instanceof Map ? origin : inBatch(origin);
  let total = 0;
  let from: AssigneeDTO | null | undefined;
  for (;;) {
    const released = await tx.deal.updateManyAndReturn({
      limit: RELEASE_BATCH,
      where: {
        ...where,
        account_id: { in: ids },
        ...columnOf(holder),
        deleted_at: null,
      },
      data: { assignee_user_id: null, assignee_agent_id: null },
      select: {
        id: true,
        account_id: true,
        pipeline_id: true,
        contact_id: true,
      },
    });
    if (!released.length) return total;
    if (from === undefined) from = await assigneeSnapshot(tx, ids[0]!, holder);
    total += released.length;
    await appendAccountEvents(
      tx,
      released.map((deal) => {
        const accountId = deal.account_id;
        const change = batch instanceof Map ? batch.get(accountId)! : batch;
        return {
          accountId,
          type: "deal.assigned",
          dealId: deal.id,
          pipelineId: deal.pipeline_id,
          contactId: deal.contact_id,
          origin: change,
          payload: assignedPayload(change.actor, null, from ?? null),
        };
      }),
    );
    if (released.length < RELEASE_BATCH) return total;
  }
}

/** The live chats of somebody who left are with nobody, each with its event;
 *  the open inbox is told here, for `chat_live` does not watch the assignee. */
export async function releaseChats(
  tx: Prisma.TransactionClient,
  accounts: string | string[],
  holder: Holder,
  origin: ChangeOrigin | Map<string, ChangeOrigin>,
): Promise<number> {
  const userId = holder.type === "user" ? holder.userId : null;
  const agentId = holder.type === "agent" ? holder.agentId : null;
  const ids = Array.isArray(accounts) ? accounts : [accounts];
  if (!ids.length) return 0;
  const batch = origin instanceof Map ? origin : inBatch(origin);
  let total = 0;
  let from: AssigneeDTO | null | undefined;
  for (;;) {
    const released = await tx.$queryRaw<
      {
        account_id: string;
        id: string;
        device_id: string;
        contact_id: string | null;
        type: DeviceType;
        is_group: boolean;
      }[]
    >`
    WITH locked AS (
      SELECT id FROM chat WHERE account_id=ANY(${ids}::text[]) AND deleted_at IS NULL
        AND (assignee_user_id = ${userId} OR assignee_agent_id = ${agentId})
      ORDER BY id LIMIT ${RELEASE_BATCH} FOR UPDATE
    ), released AS (
      UPDATE chat SET assignee_user_id = NULL, assignee_agent_id = NULL,
        updated_at = now()
      WHERE id IN (SELECT id FROM locked)
      RETURNING account_id, id, device_id, contact_id, type, is_group)
    SELECT account_id, id, device_id, contact_id, type::text AS type, is_group,
      live_event(account_id, 'chat.updated', device_id, id, NULL)::text
    FROM released`;
    if (!released.length) return total;
    if (from === undefined) from = await assigneeSnapshot(tx, ids[0]!, holder);
    total += released.length;
    await appendAccountEvents(
      tx,
      released.map((chat) => {
        const accountId = chat.account_id;
        const change = batch instanceof Map ? batch.get(accountId)! : batch;
        return {
          accountId,
          type: "chat.assigned",
          chatId: chat.id,
          contactId: chat.contact_id,
          origin: change,
          payload: {
            ...assignedPayload(change.actor, null, from ?? null),
            channel: chat.type,
            chatId: chat.id,
            deviceId: chat.device_id,
            isGroup: chat.is_group,
          },
        };
      }),
    );
    if (released.length < RELEASE_BATCH) return total;
  }
}
