import { injectable } from "tsyringe";
import type { SalesAdjustmentDTO, SalesMonthsDTO } from "@kacto/shared-types";
import type {
  ISalesClosing,
  ZoneChange,
} from "../../domain/repository/sales-closing.interface";
import { prisma } from "@core/database/prisma/prisma-client";
import { ConflictError, ValidationError, ForbiddenError } from "@shared/error";

@injectable()
export class PrismaSalesClosing implements ISalesClosing {
  async configure(account: string, zone: string, change?: ZoneChange) {
    if (change) return this.schedule(account, zone, change);
    const created =
      await prisma.$executeRaw`INSERT INTO crm_reporting(account_id,zone,first_month,next_month)
    SELECT ${account},name,first_day,first_day FROM (
      SELECT name,(date_trunc('month',timezone(name,now()))+interval '1 month')::date first_day FROM pg_timezone_names
      WHERE name=${zone}
    ) s ON CONFLICT DO NOTHING`;
    if (!created) {
      const [current] = await prisma.$queryRaw<
        { zone: string }[]
      >`SELECT zone FROM crm_reporting WHERE account_id=${account}`;
      if (!current) throw new ValidationError("Invalid time zone");
      if (current.zone !== zone)
        throw new ConflictError("Reporting zone already configured");
    }
  }
  private async schedule(account: string, zone: string, change: ZoneChange) {
    const { actor, effectiveMonth } = change;
    await prisma.$transaction(async (tx) => {
      const [member] = await tx.$queryRaw<
        unknown[]
      >`SELECT m.id FROM account_membership m JOIN "user" u ON u.id=m.user_id
        WHERE m.account_id=${account} AND m.user_id=${actor} AND m.deleted_at IS NULL AND m.role='ADMIN' AND u.deleted_at IS NULL AND u.status='ACTIVE' FOR SHARE OF m,u`;
      if (!member) throw new ForbiddenError();
      const [policy] = await tx.$queryRaw<
        unknown[]
      >`SELECT 1 FROM crm_reporting WHERE account_id=${account} FOR UPDATE`;
      if (!policy) throw new ConflictError("Reporting not configured");
      const written = await tx.$executeRaw`WITH current_period AS (
        SELECT account_id, zone,first_month,crm_period_at(account_id,zone,clock_timestamp()) AS period
        FROM crm_reporting WHERE account_id=${account}
      )
      INSERT INTO crm_reporting_zone(account_id,period,starts_at,zone)
      SELECT account_id,(period+interval '1 month')::date,
        timezone(crm_zone_for(account_id,zone,period),period+interval '1 month'),${zone}
      FROM current_period WHERE period>=first_month AND to_char(period+interval '1 month','YYYY-MM')=${effectiveMonth}
      AND EXISTS (SELECT FROM pg_timezone_names WHERE name=${zone})
      ON CONFLICT DO NOTHING`;
      if (!written) {
        const [same] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM crm_reporting_zone WHERE account_id=${account}
          AND period=(${effectiveMonth}||'-01')::date AND zone=${zone}`;
        if (!same) throw new ConflictError("Invalid zone or reporting month");
      }
    });
  }
  async adjust(account: string, actor: string, input: SalesAdjustmentDTO) {
    const { period, key, quantity, cents, reason } = input;
    await prisma.$transaction(async (tx) => {
      const actorRows =
        await tx.$queryRaw`SELECT m.id FROM account_membership m JOIN "user" u ON u.id=m.user_id
      WHERE m.account_id=${account} AND m.user_id=${actor} AND m.deleted_at IS NULL AND m.role='ADMIN' AND u.deleted_at IS NULL AND u.status='ACTIVE' FOR SHARE OF m,u`;
      if (!(actorRows as unknown[]).length) throw new ForbiddenError();
      const [policy] = await tx.$queryRaw<
        { zone: string }[]
      >`SELECT zone FROM crm_reporting WHERE account_id=${account} FOR SHARE`;
      if (!policy) throw new ConflictError("Reporting not configured");
      const changed =
        await tx.$executeRaw`INSERT INTO sales_delta(account_id,origin_month,period,quantity,cents,reason,intent,actor_id)
       SELECT account_id,period,crm_period_at(account_id,${policy.zone},clock_timestamp()),
        ${quantity},${cents}::bigint,${reason},${key}::uuid,${actor}
       FROM sales_close WHERE account_id=${account} AND period=(${period}||'-01')::date
       ON CONFLICT DO NOTHING`;
      if (!changed) {
        const [same] = await tx.$queryRaw<
          unknown[]
        >`SELECT 1 FROM sales_delta WHERE account_id=${account} AND intent=${key}::uuid AND actor_id=${actor}
         AND origin_month=(${period}||'-01')::date AND quantity=${quantity} AND cents=${cents}::bigint AND reason=${reason}`;
        if (!same)
          throw new ConflictError("Invalid period or reused adjustment key");
      }
    });
  }
  async read(account: string): Promise<SalesMonthsDTO> {
    return prisma.$transaction(
      async (tx) => {
        const [policy] = await tx.$queryRaw<
          { zone: string; first: string; current: string }[]
        >`SELECT crm_zone_for(account_id,zone,period) zone,to_char(first_month,'YYYY-MM') first,
      to_char(period,'YYYY-MM') AS current,
      (SELECT json_build_object('zone',z.zone,'effectiveMonth',to_char(z.period,'YYYY-MM')) FROM crm_reporting_zone z
      WHERE z.account_id=r.account_id AND z.period>r.period ORDER BY z.period LIMIT 1) AS "nextZone"
      FROM (SELECT *,crm_period_at(account_id,zone,now()) period FROM crm_reporting WHERE account_id=${account}) r`;
        if (!policy)
          return {
            zone: null,
            first: null,
            current: null,
            months: [],
            adjustments: [],
            asOf: new Date().toISOString(),
          };
        const months = await tx.$queryRaw<SalesMonthsDTO["months"]>`
     WITH periods AS (
       SELECT generate_series(greatest(first_month,(crm_period_at(account_id,zone,now())-interval '23 months')::date)::timestamp,
         crm_period_at(account_id,zone,now()),interval '1 month')::date AS period FROM crm_reporting WHERE account_id=${account}
     ),open_months AS (
       SELECT d.period,sum(quantity) FILTER(WHERE origin_month=period AND actor_id IS NULL) quantity,
        sum(cents) FILTER(WHERE origin_month=period AND actor_id IS NULL) cents,
        sum(quantity) FILTER(WHERE origin_month<>period OR actor_id IS NOT NULL) adjustments,
        sum(cents) FILTER(WHERE origin_month<>period OR actor_id IS NOT NULL) adjustment_cents
       FROM sales_delta d JOIN crm_reporting r ON r.account_id=d.account_id AND d.period>=r.next_month
       WHERE d.account_id=${account} GROUP BY d.period
     )
     SELECT to_char(p.period,'YYYY-MM') AS period,coalesce(c.zone,crm_zone_for(${account},(SELECT zone FROM crm_reporting WHERE account_id=${account}),p.period)) AS zone,c.closed_at IS NOT NULL AS closed,coalesce(c.rule,1)::int AS rule,
      coalesce(c.quantity,a.quantity,0)::int AS quantity,coalesce(c.cents,a.cents,0)::text AS cents,
      coalesce(c.adjustments,a.adjustments,0)::int AS adjustments,coalesce(c.adjustment_cents,a.adjustment_cents,0)::text AS "adjustmentCents"
     FROM periods p LEFT JOIN open_months a ON p.period=a.period
     LEFT JOIN sales_close c ON c.account_id=${account} AND c.period=p.period ORDER BY p.period DESC`;
        const adjustments = await tx.$queryRaw<SalesMonthsDTO["adjustments"]>`
      SELECT to_char(period,'YYYY-MM') AS period,to_char(origin_month,'YYYY-MM') AS origin,reason,quantity,cents::text,
       to_char(recorded_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "recordedAt"
      FROM sales_delta WHERE account_id=${account} AND (origin_month<>period OR actor_id IS NOT NULL)
      ORDER BY period DESC,id DESC LIMIT 100`;
        return {
          ...policy,
          months,
          adjustments,
          asOf: new Date().toISOString(),
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
}
