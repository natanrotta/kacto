import type {
  AccountTemplateFilter,
  TemplateFacets,
  TemplateWindow,
} from "@modules/whatsapp-official/domain/repository/message-templates-repository.interface";
import { injectable } from "tsyringe";
import type { TemplateSyncDTO } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import type { message_template as PrismaTemplate } from "@generated/prisma/client";
import { MessageTemplate } from "@modules/whatsapp-official/domain/entity/message-template.entity";
import type { MetaTemplate } from "@modules/whatsapp-official/domain/provider/meta-cloud-api.interface";
import type {
  IMessageTemplatesRepository,
  TemplateChange,
} from "@modules/whatsapp-official/domain/repository/message-templates-repository.interface";

function templateSearch(search?: string) {
  // Keep literal %, _ and accents consistent with the picker. Search only
  // the name and visible text, never examples or variable values.
  return search
    ? Prisma.sql`AND strpos(
        lower(regexp_replace(normalize(
          name||' '||coalesce(jsonb_path_query_first(components,'$[*] ? (@.type == "HEADER").text') #>> '{}','')||' '||
          coalesce(jsonb_path_query_first(components,'$[*] ? (@.type == "BODY").text') #>> '{}',''),NFD),
          ${"[\u0300-\u036f]"},'','g')),
        ${search
          .normalize("NFD")
          .replace(/\p{Diacritic}/gu, "")
          .toLowerCase()})>0`
    : Prisma.empty;
}
type TemplateRecord = Pick<
  PrismaTemplate,
  | "id"
  | "official_account_id"
  | "meta_template_id"
  | "name"
  | "language"
  | "category"
  | "status"
  | "quality"
  | "rejected_reason"
  | "parameter_format"
  | "components"
  | "updated_at"
>;

/** The columns of the last import, on the WABA. */
const SYNC_COLUMNS = {
  templates_synced_at: true,
  templates_saved: true,
  templates_sync_error: true,
} as const;

const toSync = (row: {
  templates_synced_at: Date | null;
  templates_saved: number;
  templates_sync_error: string | null;
}): TemplateSyncDTO | null => {
  if (!row.templates_synced_at) return null;
  const at = row.templates_synced_at.toISOString();
  return {
    status: row.templates_sync_error === null ? "DONE" : "FAILED",
    savedTemplates: row.templates_saved,
    errorReason: row.templates_sync_error,
    startedAt: at,
    finishedAt: at,
  };
};

@injectable()
export class PrismaMessageTemplatesRepository implements IMessageTemplatesRepository {
  private toEntity(row: TemplateRecord): MessageTemplate {
    return new MessageTemplate({
      id: row.id,
      officialAccountId: row.official_account_id,
      metaTemplateId: row.meta_template_id,
      name: row.name,
      language: row.language,
      category: row.category,
      status: row.status,
      quality: row.quality,
      rejectedReason: row.rejected_reason,
      parameterFormat: row.parameter_format,
      components: row.components as unknown[],
      updatedAt: row.updated_at,
    });
  }

  async list(
    officialAccountId: string,
    { take, id, after, approved, search }: TemplateWindow = { take: 21 },
  ): Promise<MessageTemplate[]> {
    try {
      const position = after
        ? Prisma.sql`AND (name,language,id)>(${after[0]},${after[1]},${after[2]})`
        : Prisma.empty;
      const single = id ? Prisma.sql`AND id=${id}` : Prisma.empty;
      const status = approved
        ? Prisma.sql`AND status='APPROVED'`
        : Prisma.empty;
      const filter = templateSearch(search);
      const rows = await prisma.$queryRaw<TemplateRecord[]>`
        SELECT id,official_account_id,meta_template_id,name,language,category,status,quality,rejected_reason,parameter_format,components,updated_at FROM message_template WHERE official_account_id=${officialAccountId} AND removed_at IS NULL
        ${position} ${single} ${status} ${filter}
        ORDER BY name,language,id LIMIT ${take}`;
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async find(
    officialAccountId: string,
    id: string,
  ): Promise<MessageTemplate | null> {
    try {
      const row = await prisma.message_template.findFirst({
        where: { id, official_account_id: officialAccountId, removed_at: null },
      });
      return row && this.toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async lastSync(officialAccountId: string): Promise<TemplateSyncDTO | null> {
    try {
      const row = await prisma.whatsapp_official_account.findUnique({
        where: { id: officialAccountId },
        select: SYNC_COLUMNS,
      });
      return row && toSync(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async lastSyncs(
    officialAccountIds: string[],
  ): Promise<Map<string, TemplateSyncDTO>> {
    if (officialAccountIds.length === 0) return new Map();
    try {
      const rows = await prisma.whatsapp_official_account.findMany({
        where: { id: { in: officialAccountIds } },
        select: { id: true, ...SYNC_COLUMNS },
      });
      const syncs = new Map<string, TemplateSyncDTO>();
      for (const row of rows) {
        const sync = toSync(row);
        if (sync) syncs.set(row.id, sync);
      }
      return syncs;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async saveImport(
    officialAccountId: string,
    templates: MetaTemplate[],
    startedAt: Date,
    now: Date,
  ): Promise<TemplateSyncDTO | null> {
    try {
      return await prisma.$transaction(
        async (tx) => {
          // The WABA's row first: two imports of it take turns here, and the
          // second one, whole as well, has the last word.
          const [account] = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM whatsapp_official_account
            WHERE id = ${officialAccountId}
            FOR UPDATE`;
          if (!account) return null;
          for (const template of templates) {
            await this.upsert(tx, officialAccountId, template, startedAt);
          }
          // What Meta no longer has. One that a webhook changed, or a newer
          // import read, after this import started is newer than what it read.
          await tx.message_template.updateMany({
            where: {
              official_account_id: officialAccountId,
              removed_at: null,
              meta_template_id: { notIn: templates.map(({ id }) => id) },
              AND: [
                {
                  OR: [{ changed_at: null }, { changed_at: { lt: startedAt } }],
                },
                {
                  OR: [
                    { imported_at: null },
                    { imported_at: { lte: startedAt } },
                  ],
                },
              ],
            },
            data: { removed_at: now },
          });
          const row = await tx.whatsapp_official_account.update({
            where: { id: officialAccountId },
            data: {
              templates_synced_at: now,
              templates_saved: templates.length,
              templates_sync_error: null,
            },
            select: SYNC_COLUMNS,
          });
          return toSync(row);
        },
        { timeout: 30_000 },
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async failImport(
    officialAccountId: string,
    reason: string,
    now: Date,
  ): Promise<TemplateSyncDTO | null> {
    try {
      const [row] = await prisma.whatsapp_official_account.updateManyAndReturn({
        where: { id: officialAccountId },
        data: {
          templates_synced_at: now,
          templates_saved: 0,
          templates_sync_error: reason,
        },
        select: SYNC_COLUMNS,
      });
      return row ? toSync(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async facets(
    accountId: string,
    officialAccountId: string | null,
  ): Promise<TemplateFacets> {
    try {
      const [summary] = await prisma.$queryRaw<TemplateFacets[]>`
 WITH catalog AS (
 SELECT language,category FROM message_template WHERE removed_at IS NULL AND official_account_id IN (SELECT id FROM whatsapp_official_account WHERE account_id=${accountId})
 ${officialAccountId ? Prisma.sql`AND official_account_id=${officialAccountId}` : Prisma.empty}
 )
 SELECT ARRAY(SELECT DISTINCT language FROM catalog ORDER BY language LIMIT 256) languages,
 count(*) FILTER(WHERE category='UTILITY')::int utility,count(*) FILTER(WHERE category='MARKETING')::int marketing,
 count(*) FILTER(WHERE category='AUTHENTICATION')::int authentication FROM catalog`;
      return summary!;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  async listByAccount(
    accountId: string,
    officialAccountId: string | null,
    limit: number,
    after?: [string, string, string],
    filters: AccountTemplateFilter = {},
  ): Promise<MessageTemplate[]> {
    try {
      const rows = await prisma.$queryRaw<TemplateRecord[]>`
 SELECT id,official_account_id,meta_template_id,name,language,category,status,quality,rejected_reason,parameter_format,components,updated_at
 FROM message_template WHERE removed_at IS NULL AND official_account_id IN (SELECT id FROM whatsapp_official_account WHERE account_id=${accountId})
 ${officialAccountId ? Prisma.sql`AND official_account_id=${officialAccountId}` : Prisma.empty}
 ${after ? Prisma.sql`AND (name,language,id)>(${after[0]},${after[1]},${after[2]})` : Prisma.empty}
 ${templateSearch(filters.search)}
 ${filters.statuses ? Prisma.sql`AND status IN (${Prisma.join(filters.statuses)})` : Prisma.empty}
 ${filters.language ? Prisma.sql`AND language=${filters.language}` : Prisma.empty}
 ${filters.category ? Prisma.sql`AND category=${filters.category}` : Prisma.empty}
 ORDER BY name,language,id LIMIT ${limit}`;
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async countSends(
    accountId: string,
    since: Date,
    deviceId: string | null,
    templateIds?: string[],
  ): Promise<Map<string, number>> {
    if (templateIds?.length === 0) return new Map();
    const ofTemplates = templateIds
      ? Prisma.sql`AND template_id IN (${Prisma.join(templateIds)})`
      : Prisma.empty;
    const ofDevice = deviceId
      ? Prisma.sql`AND device_id = ${deviceId}`
      : Prisma.empty;
    try {
      // `message_template_sends_idx` has every row this reads.
      const rows = await prisma.$queryRaw<
        { template_id: string; sends: number }[]
      >`
        SELECT template_id, count(*)::int AS sends
        FROM message
        WHERE account_id = ${accountId}
          AND template_id IS NOT NULL
          AND created_at >= ${since}
          AND status IS DISTINCT FROM 'FAILED'
          ${ofDevice} ${ofTemplates}
        GROUP BY template_id`;
      return new Map(rows.map((row) => [row.template_id, row.sends]));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async applyChange(
    wabaId: string,
    metaTemplateId: string,
    change: TemplateChange,
  ): Promise<void> {
    try {
      await prisma.message_template.updateMany({
        where: {
          meta_template_id: metaTemplateId,
          official_account: { waba_id: wabaId },
        },
        data: {
          ...(change.status !== undefined && { status: change.status }),
          ...(change.quality !== undefined && { quality: change.quality }),
          ...(change.category !== undefined && { category: change.category }),
          ...(change.rejectedReason !== undefined && {
            rejected_reason: change.rejectedReason,
          }),
          changed_at: new Date(),
        },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  private async upsert(
    tx: Prisma.TransactionClient,
    officialAccountId: string,
    template: MetaTemplate,
    startedAt: Date,
  ): Promise<void> {
    const state = {
      category: template.category,
      status: template.status,
      quality: template.quality,
      rejected_reason: template.rejectedReason,
    };
    const data = {
      name: template.name,
      language: template.language,
      parameter_format: template.parameterFormat,
      components: template.components as Prisma.InputJsonArray,
      removed_at: null,
    };
    const key = {
      official_account_id: officialAccountId,
      meta_template_id: template.id,
    };
    await tx.message_template.createMany({
      data: [{ ...key, ...data, ...state, imported_at: startedAt }],
      skipDuplicates: true,
    });
    // In this order: a webhook that comes between the two waits for the first,
    // which locks the row, and then has the last word.
    await tx.message_template.updateMany({ where: key, data });
    // When it was read, for the removal of a newer import saved before.
    await tx.message_template.updateMany({
      where: {
        ...key,
        OR: [{ imported_at: null }, { imported_at: { lt: startedAt } }],
      },
      data: { imported_at: startedAt },
    });
    await tx.message_template.updateMany({
      where: {
        ...key,
        OR: [{ changed_at: null }, { changed_at: { lt: startedAt } }],
      },
      data: state,
    });
  }
}
