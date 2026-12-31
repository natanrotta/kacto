import { bounded } from "@core/database/bounded-read";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import { notACarrier } from "@core/database/reaction-carrier";
import type {
  InboxFilter,
  ReportScope,
  DailyActivity,
  DailyActivityQuery,
  ResponseTimeQuery,
  ResponseTimes,
  ResponseTimeStats,
} from "@modules/conversations/domain/repository/conversations-repository.interface";
/** What a report counts as a message of the conversation: not a reaction or
 *  a delete (carriers), not a system notice, not a comment or a mention of a
 *  post, and not a send that failed. As `core/database/chat-activity.ts`,
 *  except for the failed send, which reached nobody. */
const countsInReports = Prisma.sql`
  ${notACarrier("m")}
  AND m.content_type <> 'system'
  AND COALESCE(m.wa_message_id, '') NOT LIKE 'comment:%'
  AND COALESCE(m.wa_message_id, '') NOT LIKE 'mention:%'
  AND (m.type = 'INBOUND'
    OR m.status IS DISTINCT FROM 'FAILED')`;

/** The devices a report reads, by the account: `message` is read through its
 *  index `(device_id, occurred_at, id)`. */
const reportDevices = (
  accountId: string,
  { deviceId, types }: ReportScope,
): Prisma.Sql => Prisma.sql`(SELECT id FROM device WHERE account_id = ${accountId} AND deleted_at IS NULL AND NOT is_notifier
  ${deviceId ? Prisma.sql`AND id=${deviceId}` : Prisma.empty}
  ${types ? Prisma.sql`AND type::text = ANY(${[...types]}::text[])` : Prisma.empty})`;

export const isWith = (assignee: InboxFilter["assignee"]): Prisma.Sql => {
  switch (assignee) {
    case undefined:
      return Prisma.empty;
    case "user":
      return Prisma.sql`AND c.assignee_user_id IS NOT NULL`;
    case "agent":
      return Prisma.sql`AND c.assignee_agent_id IS NOT NULL`;
    case "both":
      return Prisma.sql`AND (c.assignee_user_id IS NOT NULL OR c.assignee_agent_id IS NOT NULL)`;
    case "none":
      return Prisma.sql`AND c.assignee_user_id IS NULL AND c.assignee_agent_id IS NULL`;
    default:
      return "userId" in assignee
        ? Prisma.sql`AND c.assignee_user_id = ${assignee.userId}`
        : Prisma.sql`AND c.assignee_agent_id = ${assignee.agentId}`;
  }
};

interface ResponseTimeRow {
  device_id: string | null;
  is_total: boolean;
  answered: number;
  waiting: number;
  average: number | null;
  median: number | null;
  p90: number | null;
  within_target: number | null;
}

const statsOf = (row: ResponseTimeRow | undefined): ResponseTimeStats => ({
  answered: row?.answered ?? 0,
  waiting: row?.waiting ?? 0,
  averageSeconds: row?.average ?? null,
  medianSeconds: row?.median ?? null,
  p90Seconds: row?.p90 ?? null,
  withinTarget: row?.within_target ?? null,
});

export async function responseTimes(
  accountId: string,
  {
    from,
    to,
    deviceId,
    types,
    targetSeconds,
    assignee,
    detailIds,
  }: ResponseTimeQuery,
): Promise<ResponseTimes> {
  try {
    // Window only the requested period. For each chat the first inbound may
    // continue an older wait, and the last turn may be answered later. Only
    // those edges need an indexed (chat_id, occurred_at, id) lookup.
    const rows = await bounded(
      (tx) => tx.$queryRaw<ResponseTimeRow[]>`
        WITH counted AS (
          SELECT m.id, m.chat_id, m.device_id, m.type, m.occurred_at,
                 lag(m.type) OVER turn AS previous
          FROM message m
          JOIN chat c ON c.id = m.chat_id
          WHERE m.account_id = ${accountId}
            AND m.device_id IN ${reportDevices(accountId, { deviceId, types })}
            AND m.occurred_at >= ${from}::timestamp
            AND m.occurred_at < ${to}::timestamp
            AND c.account_id = ${accountId}
            AND c.deleted_at IS NULL
            AND NOT c.is_group
            ${isWith(assignee)}
            AND ${countsInReports}
          WINDOW turn AS (PARTITION BY m.chat_id ORDER BY m.occurred_at, m.id)
        ),
        turns AS (
          SELECT device_id, chat_id, type, previous, occurred_at,
                 lead(occurred_at) OVER (
                   PARTITION BY chat_id ORDER BY occurred_at, id) AS answered_at
          FROM counted
          WHERE previous IS DISTINCT FROM type
        ),
        waits AS MATERIALIZED (
          SELECT device_id,
                 EXTRACT(EPOCH FROM COALESCE(answered_at, (
                   SELECT m.occurred_at FROM message m
                   WHERE m.account_id = ${accountId} AND m.chat_id = turns.chat_id
                     AND m.occurred_at >= ${to}::timestamp AND m.type = 'OUTBOUND'
                     AND ${countsInReports}
                   ORDER BY m.occurred_at, m.id LIMIT 1
                 )) - occurred_at)::float8 AS seconds
          FROM turns
          WHERE type = 'INBOUND' AND (previous IS NOT NULL OR (
            SELECT m.type FROM message m
            WHERE m.account_id = ${accountId} AND m.chat_id = turns.chat_id
              AND m.occurred_at < ${from}::timestamp AND ${countsInReports}
            ORDER BY m.occurred_at DESC, m.id DESC LIMIT 1
          ) IS DISTINCT FROM 'INBOUND')
        )
        SELECT device_id,
               (GROUPING(device_id) = 1) AS is_total,
               count(seconds)::int AS answered,
               (count(*) - count(seconds))::int AS waiting,
               avg(seconds)::float8 AS average,
               (percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds))::float8 AS median,
               percentile_cont(0.9) WITHIN GROUP (ORDER BY seconds) AS p90,
               CASE WHEN ${targetSeconds ?? null}::int IS NOT NULL THEN
                 count(*) FILTER (WHERE seconds <= ${targetSeconds ?? null}::int)::int
               END AS within_target
        FROM waits
        GROUP BY GROUPING SETS ((device_id), ())
        ${detailIds ? Prisma.sql`HAVING GROUPING(device_id)=1 OR device_id=ANY(${detailIds}::text[])` : Prisma.empty}
        ORDER BY device_id`,
    );
    return {
      total: statsOf(rows.find((row) => row.is_total)),
      byDevice: rows.flatMap((row) =>
        row.is_total || row.device_id === null
          ? []
          : [{ deviceId: row.device_id, ...statsOf(row) }],
      ),
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function dailyActivity(
  accountId: string,
  { from, to, timeZone, deviceId, types, detailIds }: DailyActivityQuery,
): Promise<DailyActivity[]> {
  try {
    // `occurred_at` is UTC without a zone. Grouped by position: the day's
    // expression carries a parameter, which Postgres would not match twice.
    return await bounded(
      (tx) => tx.$queryRaw<DailyActivity[]>`
        SELECT m.device_id AS "deviceId",
               to_char(
                 m.occurred_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone},
                 'YYYY-MM-DD') AS day,
               count(DISTINCT m.chat_id)::int AS chats,
               (count(*) FILTER (WHERE m.type = 'INBOUND'))::int AS inbound,
               (count(*) FILTER (WHERE m.type = 'OUTBOUND'))::int AS outbound
        FROM message m
        JOIN chat c ON c.id = m.chat_id
        WHERE m.account_id = ${accountId}
          AND m.device_id IN ${reportDevices(accountId, { deviceId, types })}
          ${detailIds ? Prisma.sql`AND m.device_id=ANY(${detailIds}::text[])` : Prisma.empty}
          AND m.occurred_at >= ${from}::timestamp
          AND m.occurred_at < ${to}::timestamp
          AND c.account_id = ${accountId}
          AND c.deleted_at IS NULL
          AND ${countsInReports}
        GROUP BY 1, 2
        ORDER BY 2, 1`,
    );
  } catch (error) {
    throw mapPrismaError(error);
  }
}
