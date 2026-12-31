import { injectable } from "tsyringe";
import {
  AI_ACTION_PENDING_STATUSES,
  STAGE_AGE_DAYS,
  type HomeFilters,
  type DeviceType,
  type HomeDealTotalDTO,
  type HomeStageDTO,
  type HomeActionDTO,
  type HomeAgentDTO,
  type HomeDealDTO,
} from "@kacto/shared-types";
import { Prisma, type ai_action_status } from "@generated/prisma/client";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { bounded } from "@core/database/bounded-read";
import type {
  HomePeriod,
  IHomeRepository,
} from "../../domain/repository/home-repository.interface";

@injectable()
export class PrismaHomeRepository implements IHomeRepository {
  // Calendar midnights can be 23 or 25 hours apart. Use the same zone and
  // timestamp convention as the conversation report, including for empty days.
  async period(
    timeZone: string,
    now: Date,
    filters: HomeFilters = {},
  ): Promise<HomePeriod> {
    try {
      const [window] = await prisma.$queryRaw<
        [{ start: Date; end: Date; days: string[] }]
      >`
        WITH local_day AS (SELECT (${now}::timestamptz AT TIME ZONE ${timeZone})::date AS today)
        , bounds AS (
          SELECT coalesce(${filters.from ?? null}::date, today - 29) AS first_day,
                 coalesce(${filters.to ?? null}::date, today) AS last_day FROM local_day
        )
        SELECT (first_day::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC' AS start,
               ((last_day + 1)::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC' AS end,
               ARRAY(SELECT to_char(first_day + n, 'YYYY-MM-DD') FROM generate_series(0, last_day - first_day) n) AS days
        FROM bounds`;
      return {
        from: window.start,
        to: window.end < now ? window.end : now,
        now,
        days: window.days,
        timeZone,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async contacts(
    accountId: string,
    { from, to, now, timeZone, days }: HomePeriod,
  ) {
    try {
      // Keep older contacts in a single bucket for the all-time total.
      const rows = await bounded(
        (tx) => tx.$queryRaw<{ day: string | null; count: number }[]>`
        SELECT CASE WHEN created_at >= ${from}::timestamp AND created_at < ${to}::timestamp THEN
                 to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')
               END AS day, count(*)::int AS count
        FROM contact
        WHERE account_id = ${accountId} AND deleted_at IS NULL AND created_at < ${now}::timestamp
        GROUP BY 1`,
      );
      const counts = new Map(rows.map((row) => [row.day, row.count]));
      return {
        total: rows.reduce((sum, row) => sum + row.count, 0),
        created: days.map((day) => counts.get(day) ?? 0),
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async pipeline(
    accountId: string,
    { from, to, now, timeZone, days }: HomePeriod,
    filters: HomeFilters = {},
  ) {
    type Flow = HomeDealTotalDTO & {
      day: string;
      event: "created" | "WON" | "LOST";
    };
    type Stage = HomeStageDTO & { oldest: HomeDealDTO[] | null };
    const cutoff = (age: number) => new Date(now.getTime() - age * 86_400_000);
    const warning = cutoff(STAGE_AGE_DAYS.warning);
    const critical = cutoff(STAGE_AGE_DAYS.critical);
    const { pipelineId, assignee, stageId, minDays } = filters;
    const origin = pipelineId
      ? Prisma.sql`AND d.pipeline_id=${pipelineId}`
      : Prisma.empty;
    const owner =
      assignee === "none"
        ? Prisma.sql`AND d.assignee_agent_id IS NULL AND d.assignee_user_id IS NULL`
        : assignee
          ? Prisma.sql`AND (d.assignee_agent_id=${assignee} OR d.assignee_user_id=${assignee})`
          : Prisma.empty;
    const stage = stageId
      ? Prisma.sql`AND d.stage_id=${stageId}`
      : Prisma.empty;
    const wait = minDays
      ? Prisma.sql`AND d.stage_entered_at <= ${cutoff(Number(minDays))}::timestamp`
      : Prisma.empty;
    try {
      const { flow, rows, owners } = await bounded(async (tx) => {
        // Creation and close are independent events, often on different days.
        const flow = await tx.$queryRaw<Flow[]>`
          SELECT to_char(e.at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
                 e.event, count(*)::int AS count, sum(d.value_cents)::float8 AS "valueCents"
          FROM deal d
          JOIN contact c ON c.account_id=d.account_id AND c.id=d.contact_id AND c.deleted_at IS NULL
          CROSS JOIN LATERAL (VALUES ('created', d.created_at), (d.status::text, d.closed_at)) e(event, at)
          WHERE d.deleted_at IS NULL AND d.account_id=${accountId} ${origin} ${owner} AND e.at >= ${from}::timestamp AND e.at < ${to}::timestamp
          GROUP BY 1, 2`;

        // Rank after filtering and before grouping so the preview is bounded
        // while stage counts and sums still cover every matching deal.
        const rows = await tx.$queryRaw<Stage[]>`
          WITH ranked AS (
            SELECT d.id, d.account_id, d.stage_id, d.stage_entered_at, d.value_cents,
                   c.name, c.avatar_ref, d.assignee_user_id, d.assignee_agent_id,
                   row_number() OVER (ORDER BY d.stage_entered_at, d.id) AS rank
            FROM deal d
            JOIN contact c ON c.account_id=d.account_id AND c.id=d.contact_id AND c.deleted_at IS NULL
            WHERE d.deleted_at IS NULL AND d.account_id=${accountId} AND d.status='OPEN' ${origin} ${owner} ${stage} ${wait}
          )
          SELECT p.id AS "pipelineId", p.name AS "pipelineName", s.id, s.name, s.color::text,
                 count(d.id)::int AS count, sum(d.value_cents)::float8 AS "valueCents",
                 count(*) FILTER (WHERE d.stage_entered_at <= ${warning}::timestamp
                   AND d.stage_entered_at > ${critical}::timestamp)::int AS warning,
                 count(*) FILTER (WHERE d.stage_entered_at <= ${critical}::timestamp)::int AS critical,
                 jsonb_agg(jsonb_build_object(
                    'id', d.id, 'stageId', s.id, 'contactName', d.name, 'avatarRef', d.avatar_ref,
                    'valueCents', d.value_cents, 'enteredAt', d.stage_entered_at AT TIME ZONE 'UTC',
                    'assignee', CASE
                      WHEN a.id IS NOT NULL THEN jsonb_build_object('type', 'agent', 'id', a.id, 'name', a.name, 'color', a.color)
                      WHEN u.id IS NOT NULL THEN jsonb_build_object('type', 'user', 'id', u.id, 'name', u.name, 'avatarRef', u.avatar_ref)
                    END
                 )) FILTER (WHERE d.rank <= 5) AS oldest
          FROM pipeline p
          JOIN pipeline_stage s ON s.pipeline_id=p.id AND s.account_id=p.account_id
          LEFT JOIN ranked d ON d.stage_id=s.id AND d.account_id=s.account_id
          LEFT JOIN agent a ON d.rank <= 5 AND a.account_id=d.account_id AND a.id=d.assignee_agent_id AND a.deleted_at IS NULL
          LEFT JOIN account_membership m ON d.rank <= 5 AND m.account_id=d.account_id AND m.user_id=d.assignee_user_id AND m.deleted_at IS NULL
          LEFT JOIN "user" u ON u.id=m.user_id AND u.deleted_at IS NULL
          WHERE p.account_id=${accountId} AND s.kind<>'EXIT' AND p.deleted_at IS NULL AND s.deleted_at IS NULL
          GROUP BY p.id, s.id
          ORDER BY p.name, p.id, s.position`;
        const owners = await tx.$queryRaw<{ id: string; name: string }[]>`
          SELECT a.id, a.name FROM agent a WHERE a.account_id=${accountId} AND a.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM deal d WHERE d.deleted_at IS NULL AND d.account_id=a.account_id AND d.assignee_agent_id=a.id)
          UNION ALL
          SELECT u.id, u.name FROM account_membership m JOIN "user" u ON u.id=m.user_id
          WHERE m.account_id=${accountId} AND m.deleted_at IS NULL AND u.deleted_at IS NULL
            AND EXISTS (SELECT 1 FROM deal d WHERE d.deleted_at IS NULL AND d.account_id=m.account_id AND d.assignee_user_id=u.id)
          ORDER BY name, id`;
        return { flow, rows, owners };
      });

      const totals = (event: Flow["event"]) => {
        const byDay = new Map(
          flow
            .filter((row) => row.event === event)
            .map((row) => [row.day, row]),
        );
        return days.map((day) => {
          const row = byDay.get(day);
          return {
            count: row?.count ?? 0,
            valueCents: row?.valueCents ?? null,
          };
        });
      };
      const oldest: HomeDealDTO[] = [];
      const stages = rows.map(({ oldest: deals, ...stage }) => {
        if (deals) oldest.push(...deals);
        return stage;
      });
      return {
        open: stages.reduce((sum, stage) => sum + stage.count, 0),
        created: totals("created"),
        won: totals("WON"),
        lost: totals("LOST").map((day) => day.count),
        stages,
        owners,
        oldest: oldest.sort(
          (a, b) =>
            Date.parse(a.enteredAt) - Date.parse(b.enteredAt) ||
            a.id.localeCompare(b.id),
        ),
        asOf: now.toISOString(),
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async ai(
    accountId: string,
    { from, to, days, timeZone }: HomePeriod,
    agentId?: string,
  ) {
    const statuses = AI_ACTION_PENDING_STATUSES.map(
      (status) => status.toUpperCase() as ai_action_status,
    );
    type Activity = Omit<HomeAgentDTO, "actions"> & {
      daily: Record<string, number> | null;
    };
    try {
      return await bounded(async (tx) => {
        // All agents remain available in the selector. Pending work is independent of the date filter.
        const activity = await tx.$queryRaw<Activity[]>`
          WITH daily AS (
            SELECT agent_id, to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
                   count(*)::int AS actions
            FROM ai_action WHERE account_id=${accountId}
              AND created_at >= ${from}::timestamp AND created_at < ${to}::timestamp GROUP BY 1,2
          ), waiting AS (
            SELECT agent_id, count(*)::int AS pending FROM ai_action
            WHERE account_id=${accountId} AND status=ANY(${statuses}::ai_action_status[]) GROUP BY 1
          )
          SELECT a.id, a.name, a.color, a.active, a.queue_paused_at IS NOT NULL AS paused,
                 coalesce(w.pending,0) AS pending,
                 jsonb_object_agg(d.day,d.actions) FILTER (WHERE d.day IS NOT NULL) AS daily
          FROM agent a LEFT JOIN daily d ON d.agent_id=a.id LEFT JOIN waiting w ON w.agent_id=a.id
          WHERE a.account_id=${accountId} AND a.deleted_at IS NULL
          GROUP BY a.id,w.pending ORDER BY a.name,a.id`;
        const agents = activity.map(({ daily, ...agent }) => ({
          ...agent,
          actions: days.map((day) => daily?.[day] ?? 0),
        }));
        const actions = await tx.ai_action.findMany({
          where: {
            account_id: accountId,
            status: { in: statuses },
            ...(agentId && { agent_id: agentId }),
          },
          select: {
            id: true,
            status: true,
            title: true,
            created_at: true,
            agent: { select: { id: true, color: true, name: true } },
          },
          orderBy: [{ created_at: "asc" }, { id: "asc" }],
          take: 4,
        });
        const pending = actions.map(({ created_at, status, ...action }) => ({
          ...action,
          status: status.toLowerCase() as HomeActionDTO["status"],
          createdAt: created_at.toISOString(),
        }));
        return { agents, pending };
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async campaigns(accountId: string, now: Date) {
    try {
      return await bounded(async (tx) => {
        const where = {
          account_id: accountId,
          status: "SCHEDULED" as const,
          scheduled_at: { gte: now },
        };
        const total = await tx.email_campaign.count({ where });
        const rows = await tx.email_campaign.findMany({
          where,
          orderBy: [{ scheduled_at: "asc" }, { id: "asc" }],
          select: {
            id: true,
            name: true,
            scheduled_at: true,
            _count: {
              select: { recipients: { where: { account_id: accountId } } },
            },
          },
          take: 4,
        });
        return {
          total,
          upcoming: rows.map(({ id, name, scheduled_at, _count }) => ({
            id,
            name,
            scheduledAt: scheduled_at!.toISOString(),
            recipients: _count.recipients,
          })),
        };
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async email(accountId: string, { from, to, timeZone, days }: HomePeriod) {
    try {
      const rows = await bounded(
        (tx) => tx.$queryRaw<
          { day: string; sent: number; delivered: number; opened: number }[]
        >`
        SELECT to_char(sent_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS day,
               count(*)::int AS sent, count(delivered_at)::int AS delivered, count(opened_at)::int AS opened
        FROM email_campaign_recipient
        WHERE account_id = ${accountId} AND sent_at >= ${from}::timestamp AND sent_at < ${to}::timestamp
        GROUP BY 1`,
      );
      const byDay = new Map(rows.map(({ day, ...counts }) => [day, counts]));
      return days.map(
        (day) => byDay.get(day) ?? { sent: 0, delivered: 0, opened: 0 },
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async devices(accountId: string, types: DeviceType[]) {
    try {
      const where = {
        account_id: accountId,
        is_notifier: false,
        deleted_at: null,
        type: { in: types },
      };
      const [total, connected] = await prisma.$transaction([
        prisma.device.count({ where }),
        prisma.device.count({
          where: {
            ...where,
            OR: [
              { whatsapp: { status: "CONNECTED" } },
              { official: { status: "ACTIVE" } },
              { instagram: { status: "ACTIVE" } },
            ],
          },
        }),
      ]);
      return { connected, total };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async approvedTemplates(accountId: string) {
    try {
      return await prisma.message_template.count({
        where: {
          official_account: { account_id: accountId },
          removed_at: null,
          status: "APPROVED",
        },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
