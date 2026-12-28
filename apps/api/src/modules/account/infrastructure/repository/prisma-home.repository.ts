import { injectable } from "tsyringe";
import type { DeviceType } from "@pingo/shared-types";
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
  async period(timeZone: string, now: Date): Promise<HomePeriod> {
    try {
      const [window] = await prisma.$queryRaw<
        [{ start: Date; days: string[] }]
      >`
        WITH local_day AS (SELECT (${now}::timestamptz AT TIME ZONE ${timeZone})::date AS today)
        SELECT ((today - 29)::timestamp AT TIME ZONE ${timeZone}) AT TIME ZONE 'UTC' AS start,
               ARRAY(SELECT to_char(today - n, 'YYYY-MM-DD') FROM generate_series(29, 0, -1) n) AS days
        FROM local_day`;
      return { from: window.start, to: now, days: window.days, timeZone };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async contacts(accountId: string, { from, to, timeZone, days }: HomePeriod) {
    try {
      // Keep older contacts in a single bucket for the all-time total.
      const rows = await bounded(
        (tx) => tx.$queryRaw<{ day: string | null; count: number }[]>`
        SELECT CASE WHEN created_at >= ${from}::timestamp THEN
                 to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')
               END AS day, count(*)::int AS count
        FROM contact
        WHERE account_id = ${accountId} AND deleted_at IS NULL AND created_at < ${to}::timestamp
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

  async pipeline(accountId: string, { from, to, timeZone, days }: HomePeriod) {
    try {
      const rows = await bounded(
        (tx) => tx.$queryRaw<
          { day: string | null; count: number; valueCents: number | null }[]
        >`
        SELECT CASE WHEN status = 'WON' THEN
                 to_char(closed_at AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD')
               END AS day, count(*)::int AS count, sum(value_cents)::float8 AS "valueCents"
        FROM deal
        WHERE account_id = ${accountId} AND (status = 'OPEN' OR
          (status = 'WON' AND closed_at >= ${from}::timestamp AND closed_at < ${to}::timestamp))
        GROUP BY 1`,
      );
      const byDay = new Map(
        rows.map(({ day, count, valueCents }) => [day, { count, valueCents }]),
      );
      return {
        open: byDay.get(null)?.count ?? 0,
        won: days.map(
          (day) => byDay.get(day) ?? { count: 0, valueCents: null },
        ),
      };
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
