import { assigneeRows } from "@core/database/assignee-window";
import type { AssigneeWindow } from "@shared/util/assignee-page";
import { inOrderOf } from "@shared/util/in-order-of";
import { bounded } from "@core/database/bounded-read";
import { isWith } from "./conversation-reports";
import { type ChatPreviewDTO, type UserAvatarRef } from "@kacto/shared-types";
import { personInScope } from "@core/database/chat-person";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import { type ChatAssignee } from "@modules/conversations/domain/entity/chat.entity";
import { ChatPreview } from "@modules/conversations/domain/entity/chat-preview.entity";
import type {
  UnansweredChats,
  UnansweredFilter,
  InboxFilter,
  InboxPage,
} from "@modules/conversations/domain/repository/conversations-repository.interface";
import { containsPattern, searchFold } from "@shared/util/search-terms";
import {
  PREVIEW,
  chatWithPerson,
  notOfNotifier,
  toLastMessage,
} from "./conversation-records";

const TAB_FILTER: Record<InboxFilter["tab"], Prisma.Sql> = {
  all: Prisma.empty,
  unread: Prisma.sql`AND c.unread_count > 0`,
  waiting: Prisma.sql`AND c.waiting_since IS NOT NULL`,
  groups: Prisma.sql`AND c.is_group`,
};

/** Rows read by id come back in no order: this puts them in the given one. */
const PHONE_LIKE = /^[\d\s+().-]+$/;

/** The shortest piece of a person's name, e-mail or number that is looked
 *  for: a trigram index needs three characters, and with fewer every contact
 *  of the account matches (measured on 200k contacts: 0.9 s for one letter,
 *  0.55 s for two, 0.12 s for three). A shorter search finds groups only. */
const MIN_PERSON_SEARCH = 3;

/**
 * A search of chats: the person's contact by its name, e-mail or phone, the
 * phones and usernames the channels gave for the person, and a group by its
 * name (a group is nobody's contact). Each piece is read from its own trigram
 * index (`contact_search_idx`, `phone_search_idx`,
 * `messaging_identity_search_idx`, `chat_group_search_idx`), with the same
 * expression and fold. A number typed with its punctuation ("+55 (11) 9888")
 * is also looked for by its digits; a name with a number in it ("Apto 12") is
 * not, or every phone with a 12 would come. People are looked for only from
 * `MIN_PERSON_SEARCH` characters.
 */
export function chatSearch(accountId: string, search: string): Prisma.Sql {
  const term = search.trim().replace(/^@/, "");
  const words = containsPattern(term);
  const groups = Prisma.sql`(c.is_group AND search_fold(c.name) LIKE ${words})`;
  if ([...searchFold(term)].length < MIN_PERSON_SEARCH) {
    return Prisma.sql`AND ${groups}`;
  }
  const digits = PHONE_LIKE.test(term) ? term.replace(/\D/g, "") : "";
  const number =
    digits.length >= MIN_PERSON_SEARCH && digits !== term
      ? containsPattern(digits)
      : null;
  return Prisma.sql`AND (
    ${groups}
    OR c.contact_id IN (
      SELECT ct.id FROM contact ct
      WHERE ct.account_id = ${accountId}
        AND contact_search_text(ct.name, ct.email) LIKE ${words}
      UNION ALL
      SELECT ct.id FROM phone p JOIN contact ct ON ct.phone_id = p.id
      WHERE p.account_id = ${accountId}
        AND p.e164 LIKE ${number ?? words}
      UNION ALL
      SELECT i.contact_id FROM messaging_identity i
      WHERE i.account_id = ${accountId}
        AND i.identifier_type IN ('PHONE', 'IG_USERNAME', 'WA_USERNAME')
        AND (i.external_id LIKE ${words}
          ${number ? Prisma.sql`OR i.external_id LIKE ${number}` : Prisma.empty})))`;
}

export async function listInboxAssignees(
  accountId: string,
  deviceIds: string[] | undefined = undefined,
  win: AssigneeWindow = { take: 21 },
): Promise<ChatAssignee[]> {
  try {
    const visible = {
      account_id: accountId,
      deleted_at: null,
      last_message_at: { not: null },
      device: { is_notifier: false, deleted_at: null },
      ...(deviceIds ? { device_id: { in: deviceIds } } : {}),
    };
    const first = assigneeRows(win, "user", true);
    const users = first
      ? await prisma.user.findMany({
          where: { assigned_chats: { some: visible }, ...first.where },
          take: first.take,
          select: { id: true, name: true, avatar_ref: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        })
      : [];
    const second = assigneeRows(win, "agent", false, users.length);
    const agents = second
      ? await prisma.agent.findMany({
          where: {
            account_id: accountId,
            chats: { some: visible },
            ...second.where,
          },
          take: second.take,
          select: { id: true, name: true, key: true, color: true },
          orderBy: [{ name: "asc" }, { id: "asc" }],
        })
      : [];
    return [
      ...users.map(({ id, name, avatar_ref }) => ({
        type: "user" as const,
        id,
        name,
        avatarRef: avatar_ref as UserAvatarRef,
      })),
      ...agents.map((agent) => ({ type: "agent" as const, ...agent })),
    ];
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listInbox(
  accountId: string,
  {
    includeDealPreview,
    deviceIds,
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
    after,
    limit,
  }: InboxFilter,
): Promise<InboxPage> {
  try {
    const term = search?.trim();
    // Use the same activity as the wait indicator. A reaction or a
    // system notice changes the preview but does not answer a chat.
    const replyFilter =
      reply === "waiting"
        ? TAB_FILTER.waiting
        : reply === "sent"
          ? Prisma.sql`AND c.answered_at IS NOT NULL AND c.waiting_since IS NULL`
          : Prisma.empty;
    // A chat of a channel without a window is in neither. A person who never
    // wrote is outside of it: what may be sent is the same.
    const now = new Date();
    const windowFilter =
      window === "open"
        ? Prisma.sql`AND c.close_window_at > ${now}`
        : window === "closed"
          ? Prisma.sql`AND c.type IN ('WHATSAPP_OFFICIAL', 'INSTAGRAM')
              AND (c.close_window_at IS NULL OR c.close_window_at <= ${now})`
          : Prisma.empty;
    const matches = term ? chatSearch(accountId, term) : Prisma.empty;
    // Project only the newest label for the visible rows. No contact/deal
    // detail request until the user opens the drawer or the switcher.
    const preview = includeDealPreview
      ? Prisma.sql`,
      (SELECT json_build_object('id', d.id, 'pipelineName', p.name, 'stageName', s.name)
       FROM deal d
       JOIN pipeline p ON p.id=d.pipeline_id AND p.account_id=d.account_id
       JOIN pipeline_stage s ON s.id=d.stage_id AND s.account_id=d.account_id
       WHERE d.deleted_at IS NULL AND d.contact_id=c.contact_id AND d.account_id=c.account_id
       ORDER BY d.created_at DESC, d.id DESC LIMIT 1) AS deal`
      : Prisma.empty;
    // One more row tells whether there is another page.
    const rows = await bounded(
      (tx) => tx.$queryRaw<
        {
          id: string;
          last_message_at: Date | null;
          deal?: ChatPreviewDTO["latestDeal"];
        }[]
      >`
        SELECT c.id, c.last_message_at ${preview} FROM chat c
        WHERE c.account_id = ${accountId}
          ${
            // A chat with no message ("Nova conversa") is in no list until its
            // first one; read by its id, the dashboard opens it.
            chatIds
              ? Prisma.empty
              : Prisma.sql`AND c.last_message_at IS NOT NULL`
          }
          AND c.deleted_at IS NULL
          ${notOfNotifier("c")}
          ${deviceIds ? Prisma.sql`AND c.device_id = ANY(${deviceIds}::text[])` : Prisma.empty}
          ${types ? Prisma.sql`AND c.type::text = ANY(${types}::text[])` : Prisma.empty}
          ${chatIds ? Prisma.sql`AND c.id = ANY(${chatIds}::text[])` : Prisma.empty}
          ${TAB_FILTER[tab]}
          ${replyFilter}
          ${service ? Prisma.sql`AND c.service_closed=${service === "closed"}` : Prisma.empty}
          ${windowFilter}
          ${isWith(assignee)}
          ${sectorId === "none" ? Prisma.sql`AND c.sector_id IS NULL` : sectorId ? Prisma.sql`AND c.sector_id = ${sectorId}` : Prisma.empty}
          ${from ? Prisma.sql`AND c.last_message_at >= ${from}` : Prisma.empty}
          ${to ? Prisma.sql`AND c.last_message_at <= ${to}` : Prisma.empty}
          ${matches}
          ${
            after
              ? Prisma.sql`AND (c.last_message_at, c.id) < (${after.at}, ${after.id})`
              : Prisma.empty
          }
        ORDER BY c.last_message_at DESC, c.id DESC
        LIMIT ${limit + 1}`,
    );
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      chats: await findChatPreviews(
        accountId,
        page.map(({ id }) => id),
        includeDealPreview
          ? new Map(page.map((row) => [row.id, row.deal]))
          : undefined,
      ),
      next:
        rows.length > limit && last?.last_message_at
          ? { at: last.last_message_at, id: last.id }
          : null,
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function findChatPreviews(
  accountId: string,
  chatIds: string[],
  deals?: ReadonlyMap<string, ChatPreviewDTO["latestDeal"]>,
): Promise<ChatPreview[]> {
  if (chatIds.length === 0) return [];
  try {
    const rows = await prisma.chat.findMany({
      select: PREVIEW,
      where: {
        account_id: accountId,
        id: { in: chatIds },
        deleted_at: null,
        device: { is_notifier: false, deleted_at: null },
      },
    });
    // Only Meta identities have a scope. Fetch one scalar per distinct
    // device instead of loading every channel relation for every page.
    const ids = [
      ...new Set(
        rows
          .filter((row) => row.type !== "WHATSAPP" && !row.is_group)
          .map((row) => row.device_id),
      ),
    ];
    const scopes = ids.length
      ? await prisma.$queryRaw<{ id: string; scope: string | null }[]>`
          SELECT id, device_identity_scope(id) AS scope
          FROM device
          WHERE account_id = ${accountId} AND deleted_at IS NULL AND NOT is_notifier
            AND id = ANY(${ids}::text[])`
      : [];
    const byDevice = new Map(scopes.map(({ id, scope }) => [id, scope]));
    return inOrderOf(chatIds, rows).map((row) => {
      const person = personInScope(row, byDevice.get(row.device_id) ?? null);
      return new ChatPreview(
        chatWithPerson(row, person),
        toLastMessage(row),
        person.avatarKey,
        {
          waitingSince: row.waiting_since,
          serviceClosed: row.service_closed,
          hasPostMessages: row.has_post_messages,
        },
        person.avatarRef,
        deals?.get(row.id),
        row.sector,
      );
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function countUnreadChats(
  accountId: string,
  deviceIds?: string[],
): Promise<number> {
  try {
    const [row] = await prisma.$queryRaw<[{ count: number }]>`
        SELECT count(*)::int AS count FROM chat c
        WHERE c.account_id = ${accountId}
          AND c.last_message_at IS NOT NULL
          AND c.deleted_at IS NULL
          ${notOfNotifier("c")}
          ${deviceIds ? Prisma.sql`AND c.device_id = ANY(${deviceIds}::text[])` : Prisma.empty}
          ${TAB_FILTER.unread}`;
    return row.count;
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listUnanswered(
  accountId: string,
  { deviceId, since, assignee, includeGroups, limit, types }: UnansweredFilter,
): Promise<UnansweredChats> {
  try {
    // The literal predicate of the "waiting" tab, for `chat_waiting_idx`.
    const rows = await bounded(
      (tx) => tx.$queryRaw<{ id: string; total: number }[]>`
        SELECT c.id, count(*) OVER ()::int AS total FROM chat c
        WHERE c.account_id = ${accountId}
          AND c.deleted_at IS NULL
          AND c.waiting_since IS NOT NULL
          ${notOfNotifier("c")}
          ${deviceId ? Prisma.sql`AND c.device_id = ${deviceId}` : Prisma.empty}
          ${types ? Prisma.sql`AND c.type::text = ANY(${[...types]}::text[])` : Prisma.empty}
          ${includeGroups ? Prisma.empty : Prisma.sql`AND NOT c.is_group`}
          ${isWith(assignee)}
          ${since?.from ? Prisma.sql`AND c.waiting_since >= ${since.from}::timestamp` : Prisma.empty}
          ${since?.to ? Prisma.sql`AND c.waiting_since < ${since.to}::timestamp` : Prisma.empty}
        ORDER BY c.waiting_since, c.id
        LIMIT ${limit}`,
    );
    return {
      total: rows[0]?.total ?? 0,
      chats: await findChatPreviews(
        accountId,
        rows.map(({ id }) => id),
      ),
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}
