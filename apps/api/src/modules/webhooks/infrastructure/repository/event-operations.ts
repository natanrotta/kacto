import {
  normalizeSeatFeatures,
  ACCOUNT_EVENT_TYPES,
  DEVICE_TYPES,
} from "@pingo/shared-types";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";
import type {
  EventOperationRow,
  EventDecisionTrace,
  EventOperations,
  EventOperationsFilter,
} from "@pingo/shared-types";
import {
  canDeliverToAccount,
  canDeliverToAgent,
  canDeliverWebhook,
} from "@core/database/account-features";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";

const PAGE = 30;

// Compute the entitlement predicates in the same snapshot as totals and rows.
function scope(keys: string[]) {
  const features = normalizeSeatFeatures(keys);
  const reader = new EventReader(features);
  const types = [...reader.types],
    channels = [...reader.channels];
  const all =
    types.length === ACCOUNT_EVENT_TYPES.length &&
    channels.length === DEVICE_TYPES.length;
  const agents = features.includes("AI_ACTIONS") && features.includes("MCP");
  const devices = Prisma.sql`type::text=ANY(${channels}::text[])`;
  const fact = all
    ? Prisma.sql`true`
    : Prisma.sql`(type=ANY(${types}::text[]) AND (payload->>'channel' IS NULL OR payload->>'channel'=ANY(${channels}::text[])))`;
  const work = Prisma.sql`(${agents} AND event_types <@ ${types}::text[] AND CASE subject_type
   WHEN 'chat' THEN EXISTS(SELECT FROM chat WHERE id=w.subject_id AND ${devices})
   WHEN 'device' THEN EXISTS(SELECT FROM device WHERE id=w.subject_id AND ${devices})
   ELSE true END)`;
  const input = Prisma.sql`(CASE source WHEN 'email' THEN ${features.includes("EMAIL_MARKETING")} WHEN 'instagram' THEN ${features.includes("INSTAGRAM")} WHEN 'whatsapp' THEN ${features.includes("WHATSAPP_OFFICIAL")} ELSE false END)`;
  const history = Prisma.sql`((destination NOT IN ('agent','pull') OR ${agents})
   AND scope_channels <@ ${channels}::text[] AND scope_types <@ ${types}::text[]
   AND (${all} OR scope_captured AND CASE WHEN destination IN ('device','device_event') THEN cardinality(scope_channels)>0
    WHEN destination IN ('account','account_event') THEN cardinality(scope_types)>0 ELSE true END))`;
  return { agents, devices, fact, work, input, history, channels, all };
}
type Scope = ReturnType<typeof scope>;
function pending(accountId: string, now: Date, access: Scope) {
  // Use the same gates and FIFO partitions as claimNext. A search must not
  // remove an earlier event before we identify the head of each line.
  return Prisma.sql`
  WITH lines AS (
    SELECT id,created_at AS at,event_type,coalesce(event_id,'evt_'||device_id||'_'||event_seq) AS event_id,
      account_webhook_id,agent_id,device_id,attempts,cycle,last_status_code,last_error,claim_id,next_attempt_at,
      first_value(id) OVER (PARTITION BY account_webhook_id,agent_id,device_id,hook ORDER BY event_seq,id) AS head,
      CASE WHEN device_id IS NOT NULL THEN ${canDeliverWebhook}
        WHEN agent_id IS NOT NULL THEN ${canDeliverToAgent}
        ELSE ${canDeliverToAccount} END AS enabled
    FROM webhook_delivery WHERE status='PENDING' AND (
      (account_webhook_id IN (SELECT id FROM account_webhook WHERE account_id=${accountId}) AND
        ${
          access.all
            ? Prisma.sql`true`
            : Prisma.sql`CASE event_type
          WHEN 'batch.completed' THEN (SELECT bool_and(${access.fact}) FROM account_event WHERE account_id=${accountId} AND batch_event_id=webhook_delivery.event_id)
          WHEN 'chat.started' THEN EXISTS(SELECT FROM account_event WHERE account_id=${accountId} AND type='chat.started' AND (batch_id=webhook_delivery.event_id OR id=webhook_delivery.event_id) AND ${access.fact})
          ELSE EXISTS(SELECT FROM account_event WHERE account_id=${accountId} AND id=webhook_delivery.event_id AND ${access.fact})
        END`
        })
      OR (${access.agents} AND agent_id IN (SELECT id FROM agent WHERE account_id=${accountId}) AND
       ${
         access.all
           ? Prisma.sql`true`
           : Prisma.sql`EXISTS(SELECT FROM agent_work w WHERE w.agent_id=webhook_delivery.agent_id AND w.account_id=${accountId} AND ${access.work}
          AND (w.id=webhook_delivery.event_id OR (w.subject_type='action' AND w.subject_id||':decided'=webhook_delivery.event_id)))`
       })
      OR device_id IN (SELECT id FROM device WHERE account_id=${accountId} AND ${access.devices}))
  )
  SELECT *, CASE
    WHEN claim_id IS NOT NULL AND next_attempt_at > ${now} THEN 'sending'
    WHEN head<>id THEN 'blocked'
    WHEN NOT enabled THEN 'suspended'
    WHEN claim_id IS NOT NULL THEN 'overdue'
    WHEN next_attempt_at <= ${now} THEN 'ready'
    WHEN attempts>0 THEN 'retry' ELSE 'scheduled' END AS state
  FROM lines`;
}

function timeline(
  accountId: string,
  filter: EventOperationsFilter,
  access: Scope,
) {
  switch (filter.view) {
    case "queue":
      return Prisma.sql`
   SELECT id,event_id,event_type,
     CASE WHEN device_id IS NOT NULL THEN 'device' WHEN agent_id IS NOT NULL THEN 'agent' ELSE 'account' END AS destination,
     coalesce(device_id,agent_id,account_webhook_id) AS destination_id,id AS delivery_id,
     nullif(head,id) AS blocked_by,state,cycle,attempts AS attempt,last_status_code AS http_code,
     last_error AS error,at,NULL::timestamp AS finished_at,next_attempt_at AS next_at,NULL::timestamp AS confirmed_at
   FROM q`;
    case "changes":
      return Prisma.sql`
   SELECT lpad(id::text,20,'0') AS id,coalesce(operator_id,'system') AS event_id,hook AS event_type,destination,destination_id,
   NULL::text AS delivery_id,NULL::text AS blocked_by,reason AS state,NULL::int AS cycle,NULL::int AS attempt,
   NULL::int AS http_code,NULL::text AS error,created_at AS at,NULL::timestamp AS finished_at,
   NULL::timestamp AS next_at,NULL::timestamp AS confirmed_at
   FROM destination_revision WHERE account_id=${accountId} AND CASE destination WHEN 'agent' THEN ${access.agents}
    WHEN 'device' THEN EXISTS(SELECT FROM device WHERE id=destination_id AND ${access.devices}) ELSE true END`;
    case "inbox":
      return Prisma.sql`
   SELECT id,id AS event_id,kind AS event_type,source AS destination,target_id AS destination_id,
   NULL::text AS delivery_id,NULL::text AS blocked_by,state,NULL::int AS cycle,attempts AS attempt,
   NULL::int AS http_code,NULL::text AS error,created_at AS at,finished_at,
   CASE WHEN finished_at IS NULL THEN due_at END AS next_at,NULL::timestamp AS confirmed_at
   FROM event_inbox WHERE account_id=${accountId} AND ${access.input}`;
    case "history":
      return Prisma.sql`
   SELECT id,event_id,NULL::text AS event_type,destination,destination_id,delivery_id,NULL::text AS blocked_by,
     outcome AS state,cycle,attempt,http_code,error,started_at AS at,finished_at,next_at,NULL::timestamp AS confirmed_at
   FROM delivery_attempt WHERE account_id=${accountId} AND ${access.history}`;
    case "works":
      return Prisma.sql`
   SELECT id,CASE WHEN subject_type='action' AND via='webhook' THEN subject_id||':decided' ELSE id END AS event_id,
     NULL::text AS event_type,coalesce(via,'agent') AS destination,agent_id AS destination_id,
     NULL::text AS delivery_id,NULL::text AS blocked_by,status AS state,cycle,attempts AS attempt,NULL::int AS http_code,error,
     created_at AS at,finished_at,CASE WHEN status='delivered' THEN expires_at WHEN status IN ('queued','gathering','held') THEN due_at END AS next_at,confirmed_at
   FROM agent_work w WHERE account_id=${accountId} AND ${access.work}
     ${
       filter.eventId
         ? Prisma.sql`AND (w.id=${filter.eventId} OR (subject_type='action' AND subject_id||':decided'=${filter.eventId})
      OR EXISTS (SELECT 1 FROM agent_work_event e WHERE e.work_id=w.id AND e.event_id=${filter.eventId}))`
         : Prisma.empty
     }`;
    case "events":
      return Prisma.sql`
   SELECT id,coalesce(batch_event_id,CASE WHEN type='chat.started' THEN coalesce(batch_id,id) ELSE id END) AS event_id,
     type AS event_type,'account_event' AS destination,account_id AS destination_id,NULL::text AS delivery_id,
     NULL::text AS blocked_by,coalesce(disposition,CASE WHEN seq IS NULL THEN 'unpublished' ELSE 'unknown' END) AS state,
     NULL::int AS cycle,NULL::int AS attempt,NULL::int AS http_code,NULL::text AS error,
     created_at AS at,published_at AS finished_at,NULL::timestamp AS next_at,NULL::timestamp AS confirmed_at
   FROM account_event WHERE account_id=${accountId} AND ${access.fact}
   UNION ALL
   SELECT 'evt_'||e.device_id||'_'||e.seq,'evt_'||e.device_id||'_'||e.seq,e.type,'device_event',e.device_id,
     NULL,NULL,coalesce(e.disposition,CASE WHEN e.seq>s.relayed_seq THEN 'unpublished' ELSE 'unknown' END),
     NULL,NULL,NULL,NULL,e.created_at,e.published_at,NULL,NULL
   FROM device_event e JOIN device d ON e.device_id=d.id
     LEFT JOIN device_event_stream s ON s.device_id=e.device_id WHERE d.account_id=${accountId} AND d.type::text=ANY(${access.channels}::text[])`;
  }
}

type Dates = "at" | "nextAt" | "finishedAt" | "confirmedAt";
type Row = Omit<EventOperationRow, Dates> & {
  at: Date;
  nextAt: Date | null;
  finishedAt: Date | null;
  confirmedAt: Date | null;
};

export async function readEventOperations(
  accountId: string,
  filter: EventOperationsFilter,
): Promise<EventOperations> {
  const now = new Date();
  const since = new Date(now.getTime() - 86400000);
  const [result, trace] = await prisma.$transaction(
    async (tx) => {
      const access = scope(
        (
          await tx.account_feature.findMany({
            where: { account_id: accountId },
            select: { key: true },
          })
        ).map((r) => r.key),
      );
      const queue = pending(accountId, now, access);
      const source = timeline(accountId, filter, access);
      const oldestFirst = filter.view === "queue";
      const direction = oldestFirst ? Prisma.sql`ASC` : Prisma.sql`DESC`;
      const cursor =
        filter.before && filter.beforeId
          ? Prisma.sql`AND (at,id) ${oldestFirst ? Prisma.sql`>` : Prisma.sql`<`} (${new Date(filter.before)},${filter.beforeId})`
          : Prisma.empty;
      const selected =
        filter.view === "history" && access.agents && filter.eventId;
      const byWork = selected
        ? Prisma.sql`OR (destination IN ('agent','pull') AND event_id IN (
        SELECT link.work_id FROM agent_work_event link JOIN agent_work w ON w.id=link.work_id
        WHERE link.event_id=${selected} AND w.account_id=${accountId} AND ${access.work}
          AND EXISTS (SELECT FROM account_event e WHERE e.id=link.event_id AND e.account_id=w.account_id AND ${access.fact})
      ))`
        : Prisma.empty;
      // An individual fact may have been delivered as part of a single account batch.
      const byBatch =
        filter.view === "history" && filter.eventId
          ? Prisma.sql`OR (destination='account' AND event_id IN (
        SELECT coalesce(batch_event_id,CASE WHEN type='chat.started' THEN batch_id END)
        FROM account_event WHERE id=${filter.eventId} AND account_id=${accountId} AND ${access.fact}
      ))`
          : Prisma.empty;
      const match =
        filter.eventId && filter.view !== "works"
          ? Prisma.sql`AND (event_id=${filter.eventId} OR id=${filter.eventId} OR delivery_id=${filter.eventId} ${byWork} ${byBatch})`
          : Prisma.empty;
      return Promise.all([
        // Both aggregates and the FIFO page read the same queue. Compute the
        // window and visibility predicates once, before any user filter.
        tx.$queryRaw<
          (Row & { counts: EventOperations["counts"]; oldest: Date | null })[]
        >`
   WITH q AS MATERIALIZED (${queue}), outcomes AS (
     SELECT count(*) FILTER(WHERE outcome='accepted')::int AS "accepted24h",
       count(*) FILTER(WHERE outcome IN ('failed','expired'))::int AS "failed24h",
       count(*) FILTER(WHERE outcome='interrupted')::int AS "interrupted24h"
     FROM delivery_attempt WHERE account_id=${accountId} AND ${access.history} AND finished_at>=${since}
   ), backlog AS (
     SELECT count(*)::int AS pending,min(at) AS oldest,
       count(*) FILTER(WHERE state='ready')::int AS ready,
       count(*) FILTER(WHERE state='sending')::int AS sending,
       count(*) FILTER(WHERE state='overdue')::int AS overdue,
       count(*) FILTER(WHERE state='scheduled')::int AS scheduled,
       count(*) FILTER(WHERE state='retry')::int AS retry,
       count(*) FILTER(WHERE state='blocked')::int AS blocked,
       count(*) FILTER(WHERE state='suspended')::int AS suspended FROM q
   )
   , summary AS (SELECT backlog.*,outcomes.*,
     (SELECT count(*)::int FROM event_inbox WHERE account_id=${accountId} AND ${access.input} AND finished_at IS NULL) AS "waitingInput",
     (SELECT count(*)::int FROM event_inbox WHERE account_id=${accountId} AND ${access.input} AND finished_at>=${since} AND state NOT IN ('applied','ignored')) AS "inboxFailures24h",
     (SELECT count(*)::int FROM account_event WHERE account_id=${accountId} AND ${access.fact} AND seq IS NULL) AS unpublished,
     (SELECT count(*)::int FROM account_event_batch b WHERE account_id=${accountId} AND due_at<=${now} AND EXISTS (SELECT FROM account_event WHERE account_id=b.account_id AND batch_id=b.batch_id AND ${access.fact})) AS "overdueBatches",
     (SELECT coalesce(sum(last_seq-relayed_seq),0)::int FROM device_event_stream s JOIN device d ON d.id=s.device_id WHERE d.account_id=${accountId} AND d.type::text=ANY(${access.channels}::text[])) AS "deviceLag",
     ((SELECT count(*) FROM account_event WHERE account_id=${accountId} AND ${access.fact} AND disposition='quarantined' AND published_at>=${since})+
      (SELECT count(*) FROM device_event e JOIN device d ON d.id=e.device_id WHERE d.account_id=${accountId} AND d.type::text=ANY(${access.channels}::text[]) AND disposition='quarantined' AND published_at>=${since}))::int AS "quarantined24h",
     (SELECT count(*)::int FROM agent_work w WHERE account_id=${accountId} AND ${access.work} AND status='delivered') AS "awaitingConfirmation",
     (SELECT count(*)::int FROM agent_work w WHERE account_id=${accountId} AND ${access.work} AND confirmed_at>=${since}) AS "confirmed24h"
   FROM backlog CROSS JOIN outcomes), page AS (
    SELECT id,event_id AS "eventId",event_type AS "eventType",destination,destination_id AS "destinationId",
      delivery_id AS "deliveryId",blocked_by AS "blockedBy",state,cycle,attempt,http_code AS "httpCode",
      CASE WHEN error ~ '^[a-z_]{1,48}$' THEN error WHEN error IS NOT NULL THEN 'unknown' END AS error,
      at,finished_at AS "finishedAt",next_at AS "nextAt",confirmed_at AS "confirmedAt"
    FROM (${source}) timeline WHERE true ${match} ${cursor}
    ${filter.destinationId ? Prisma.sql`AND destination_id=${filter.destinationId}` : Prisma.empty}
    ${filter.state ? Prisma.sql`AND state=${filter.state}` : Prisma.empty}
    ${filter.httpCode ? Prisma.sql`AND http_code=${filter.httpCode}` : Prisma.empty}
    ${filter.eventType ? Prisma.sql`AND event_type=${filter.eventType}` : Prisma.empty}
    ORDER BY at ${direction},id ${direction} LIMIT ${PAGE + 1})
    SELECT (to_jsonb(summary)-'oldest') AS counts,summary.oldest,page.*
    FROM summary LEFT JOIN page ON true
    ORDER BY page.at ${direction},page.id ${direction}`,
        selected ? decisionTrace(tx, accountId, selected, access) : undefined,
      ]);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
  );
  const { oldest, counts } = result[0]!;
  // For an empty page the left join retains the summary alone.
  const rows = result.flatMap(
    ({ counts: _counts, oldest: _oldest, ...item }) =>
      item.id === null ? [] : [item],
  );
  return {
    ...(trace && { trace }),
    observedAt: now.toISOString(),
    counts,
    oldestPendingAt: oldest?.toISOString() ?? null,
    items: rows.slice(0, PAGE).map((row) => ({
      ...row,
      at: row.at.toISOString(),
      nextAt: row.nextAt?.toISOString() ?? null,
      finishedAt: row.finishedAt?.toISOString() ?? null,
      confirmedAt: row.confirmedAt?.toISOString() ?? null,
    })),
    hasMore: rows.length > PAGE,
  };
}

// Attempt identifiers can be either a source event (account webhooks) or a
// grouped work (agent webhooks and pull). Follow the relation in either direction.
// Keep the existing reader gates, and never project payloads, arguments or results.
const TRACE_LIMIT = 10;
const ACTION_LIMIT = 3;
async function decisionTrace(
  tx: Prisma.TransactionClient,
  accountId: string,
  selected: string,
  access: Scope,
): Promise<EventOperations["trace"]> {
  type Entry = Omit<EventDecisionTrace, "createdAt" | "work"> & {
    createdAt: Date;
    workId: string | null;
    agentName: string;
    status: NonNullable<EventDecisionTrace["work"]>["status"];
    confirmedAt: Date | null;
    attempts: number;
    actions: NonNullable<EventDecisionTrace["work"]>["actions"];
  };
  const rows = await tx.$queryRaw<Entry[]>`
 WITH events AS (
   SELECT id,type,created_at FROM account_event
   WHERE account_id=${accountId} AND ${access.fact} AND id IN (
     SELECT ${selected}::text UNION ALL
     SELECT l.event_id FROM agent_work_event l JOIN agent_work w ON w.id=l.work_id
     WHERE w.account_id=${accountId} AND w.id=${selected} AND ${access.work}
   )
 ), steps AS (
   SELECT e.id AS "eventId", e.type AS "eventType", e.created_at AS "createdAt",
     CASE WHEN d.event_id IS NOT NULL THEN jsonb_build_object(
       'reason',d.reason,'mode',d.mode,'revision',d.revision,'ownerName',responsible.name,
       'elapsedMs',greatest(0,round(extract(epoch from d.created_at-e.created_at)*1000))
     ) END AS decision,
     linked.id AS "workId", linked.name AS "agentName",linked.status,
     linked.confirmed_at AS "confirmedAt",linked.attempts
   FROM events e
   LEFT JOIN operation_decision d ON d.event_id=e.id AND d.account_id=${accountId}
   LEFT JOIN agent responsible ON responsible.id=d.owner AND responsible.account_id=d.account_id
   LEFT JOIN LATERAL (
     SELECT w.id,a.name,w.status,w.confirmed_at,w.attempts
     FROM agent_work_event l JOIN agent_work w ON w.id=l.work_id
     JOIN agent a ON a.id=w.agent_id AND a.account_id=w.account_id
     WHERE l.event_id=e.id AND w.account_id=${accountId} AND ${access.work}
       AND (e.id=${selected} OR w.id=${selected})
   ) linked ON true
   WHERE d.event_id IS NOT NULL OR linked.id IS NOT NULL
   ORDER BY e.created_at DESC,e.id,linked.id LIMIT ${TRACE_LIMIT + 1}
 )
 SELECT s.*, coalesce((
   SELECT jsonb_agg(item ORDER BY item.at DESC,item.id) FROM (
     SELECT id,kind,lower(status::text) AS status,created_at AS at FROM ai_action
     WHERE account_id=${accountId} AND work_id=s."workId"
     ORDER BY created_at DESC,id LIMIT ${ACTION_LIMIT + 1}
   ) item
 ),'[]'::jsonb) AS actions
 FROM steps s ORDER BY s."createdAt" DESC,s."eventId",s."workId"`;
  if (!rows.length) return undefined;
  return {
    hasMore: rows.length > TRACE_LIMIT,
    entries: rows.slice(0, TRACE_LIMIT).map((r) => ({
      eventId: r.eventId,
      eventType: r.eventType,
      createdAt: r.createdAt.toISOString(),
      decision: r.decision,
      work: r.workId
        ? {
            id: r.workId,
            agentName: r.agentName,
            status: r.status,
            confirmedAt: r.confirmedAt?.toISOString() ?? null,
            attempts: r.attempts,
            actions: r.actions
              .slice(0, ACTION_LIMIT)
              .map(({ id, kind, status }) => ({ id, kind, status })),
            hasMoreActions: r.actions.length > ACTION_LIMIT,
          }
        : null,
    })),
  };
}
