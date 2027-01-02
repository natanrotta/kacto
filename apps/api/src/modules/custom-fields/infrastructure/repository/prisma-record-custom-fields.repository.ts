import { isDeepStrictEqual } from "node:util";
import { injectable } from "tsyringe";
import {
  type CustomFieldOptionDTO,
  type CustomFieldsChangeDTO,
  type CustomFieldValue,
  MAX_CUSTOM_TEMPLATES_PER_RECORD,
} from "@kacto/shared-types";
import {
  appendAccountEvents,
  eventSubjectOf,
} from "@core/database/append-account-event";
import {
  customFieldTables,
  writeCustomValues,
} from "@core/database/custom-field-tables";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { bulkClient, inTransaction } from "@core/database/transaction";
import { Prisma } from "@generated/prisma/client";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import type {
  IRecordCustomFieldsRepository,
  RecordCustomFields,
  RecordRef,
  RecordTemplate,
} from "@modules/custom-fields/domain/repository/record-custom-fields-repository.interface";
import type { VersionField } from "@modules/custom-fields/domain/entity/custom-field-template.entity";
import {
  customFieldNotFound,
  customRecordLimit,
  customTemplateArchived,
  customTemplateNotFound,
} from "@modules/custom-fields/domain/value-object/custom-field-errors";
import type { CustomValueWrite } from "@modules/custom-fields/domain/value-object/custom-field-value";

type LinkRow = Awaited<
  ReturnType<ReturnType<typeof customFieldTables>["links"]>
>[number];

/** The version the record has, then the template's other fields: one of those
 *  shows where it was answered. */
const toRecordTemplate = ({
  template,
  linked_version,
  hidden_field_ids,
}: LinkRow): RecordTemplate => {
  const retained = new Set(template.fields.map((f) => f.id));
  const own = (linked_version.fields as unknown as VersionField[]).filter(
    (field) => retained.has(field.id),
  );
  const ownIds = new Set(own.map(({ id }) => id));
  const fields = [
    ...own.map((field) => ({ ...field, isArchived: false })),
    ...template.fields
      .filter(({ id }) => !ownIds.has(id))
      .map((field) => ({
        id: field.id,
        label: field.label,
        type: field.type,
        options: field.options as unknown as CustomFieldOptionDTO[],
        isRequired: field.is_required,
        isArchived: true,
      })),
  ];
  return {
    id: template.id,
    name: linked_version.name,
    description: linked_version.description,
    isOutdated: linked_version.number < template.version,
    fields: fields.filter(({ id }) => !hidden_field_ids.includes(id)),
  };
};

@injectable()
export class PrismaRecordCustomFieldsRepository implements IRecordCustomFieldsRepository {
  async find(
    record: RecordRef,
    templateId?: string | string[],
  ): Promise<RecordCustomFields | null> {
    if (Array.isArray(templateId))
      return this.findTemplates(record, templateId);
    const tables = customFieldTables(bulkClient(), record);
    try {
      const [exists, links, values] = await Promise.all([
        tables.exists(),
        tables.links(templateId),
        tables.values(templateId),
      ]);
      if (!exists) return null;
      return {
        templates: links.map(toRecordTemplate),
        values: new Map(
          values.map((row) => [row.field_id, row.value as CustomFieldValue]),
        ),
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  // Read all selected links, their pinned versions, archived answers and
  // current definitions in a single statement snapshot.
  private async findTemplates(
    record: RecordRef,
    ids: string[],
  ): Promise<RecordCustomFields | null> {
    if (!ids.length) return { templates: [], values: new Map() };
    const { id, accountId, kind } = record;
    const sql = Prisma.sql;
    const contact = kind === "contact";
    const owner = contact ? sql`contact_id` : sql`deal_id`;
    try {
      const rows = await prisma.$queryRaw<
        (LinkRow & { answers: Record<string, CustomFieldValue> })[]
      >(sql`
        SELECT l.hidden_field_ids, jsonb_build_object('id',t.id,'version',t.version,
          'fields',COALESCE(jsonb_agg(to_jsonb(f) ORDER BY f.position) FILTER(WHERE f.id IS NOT NULL),'[]')) AS template,
          to_jsonb(s) AS linked_version,
          COALESCE(jsonb_object_agg(v.field_id,v.value) FILTER(WHERE v.field_id IS NOT NULL),'{}') AS answers
        FROM ${contact ? sql`contact_custom_template` : sql`deal_custom_template`} l
        JOIN ${contact ? sql`contact` : sql`deal`} r ON r.id=l.${owner} AND r.account_id=l.account_id
        JOIN custom_field_template t ON t.id=l.template_id AND t.account_id=l.account_id
        JOIN custom_field_template_version s ON s.template_id=t.id AND s.number=l.version AND s.account_id=t.account_id
        LEFT JOIN custom_field f ON f.template_id=t.id AND f.account_id=t.account_id
        LEFT JOIN ${contact ? sql`contact_custom_value` : sql`deal_custom_value`} v
          ON v.field_id=f.id AND v.account_id=f.account_id AND v.${owner}=r.id
        WHERE r.id=${id} AND r.account_id=${accountId} AND t.id IN (${Prisma.join(ids)})
          AND l.deleted_at IS NULL AND t.deleted_at IS NULL AND t.archived_at IS NULL
          AND r.deleted_at IS NULL
        GROUP BY l.created_at,l.hidden_field_ids,t.id,s.template_id,s.number ORDER BY l.created_at,t.id`);
      return {
        templates: rows.map(toRecordTemplate),
        values: new Map(rows.flatMap((r) => Object.entries(r.answers))),
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  link(
    record: RecordRef,
    templateId: string,
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return this.write(record, origin, async (tx) => {
      const tables = customFieldTables(tx, record);
      await this.holdTemplate(tx, record, templateId);
      const template = await tx.custom_field_template.findFirst({
        where: {
          id: templateId,
          account_id: record.accountId,
          deleted_at: null,
        },
        include: { fields: { where: { deleted_at: null } } },
      });
      if (!template) throw customTemplateNotFound();
      if (template.archived_at) throw customTemplateArchived();
      const before = await tables.linkOf(templateId);
      if (before && !before.deleted_at) return null;
      if ((await tables.links()).length >= MAX_CUSTOM_TEMPLATES_PER_RECORD)
        throw customRecordLimit(MAX_CUSTOM_TEMPLATES_PER_RECORD);
      const linked: CustomFieldsChangeDTO = {
        template: { id: template.id, name: template.name, change: "linked" },
      };
      const link = { version: template.version, created_at: new Date() };
      if (before) {
        await tables.setLink(templateId, {
          ...link,
          deleted_at: null,
          hidden_field_ids: [],
        });
        return linked;
      }
      await tables.createLinks([{ ...link, template_id: templateId }]);
      await tables.createValues(
        template.fields.flatMap(({ id, default_value }) =>
          default_value === null
            ? []
            : [
                {
                  field_id: id,
                  value: default_value as Prisma.InputJsonValue,
                },
              ],
        ),
      );
      return linked;
    });
  }

  unlink(
    record: RecordRef,
    templateId: string,
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return this.write(record, origin, async (tx) => {
      await this.holdTemplate(tx, record, templateId);
      const template = await tx.custom_field_template.findFirst({
        where: {
          id: templateId,
          account_id: record.accountId,
          deleted_at: null,
        },
        select: { id: true, name: true, archived_at: true },
      });
      if (template?.archived_at) throw customTemplateArchived();
      const tables = customFieldTables(tx, record);
      const link = await tables.linkOf(templateId);
      if (!link || link.deleted_at) return null;
      await tables.setLink(templateId, { deleted_at: new Date() });
      return (
        template && {
          template: {
            id: template.id,
            name: template.name,
            change: "unlinked",
          },
        }
      );
    });
  }

  upgrade(
    record: RecordRef,
    templateId: string,
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return this.write(record, origin, async (tx) => {
      await this.holdTemplate(tx, record, templateId);
      const { template, version } = await this.linkOf(tx, record, templateId);
      if (version === template.version) return null;
      await customFieldTables(tx, record).setLink(templateId, {
        version: template.version,
      });
      return {
        template: { id: template.id, name: template.name, change: "upgraded" },
      };
    });
  }

  hideField(
    record: RecordRef,
    templateId: string,
    fieldId: string,
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return this.write(record, origin, async (tx) => {
      const { template, hidden_field_ids } = await this.linkOf(
        tx,
        record,
        templateId,
      );
      const field = template.fields.find(({ id }) => id === fieldId);
      if (!field) throw customFieldNotFound();
      if (hidden_field_ids.includes(fieldId)) return null;
      await customFieldTables(tx, record).setLink(templateId, {
        hidden_field_ids: [...hidden_field_ids, fieldId],
      });
      return {
        customFields: [{ id: field.id, label: field.label }],
        template: {
          id: template.id,
          name: template.name,
          change: "field_removed",
        },
      };
    });
  }

  saveValues(
    record: RecordRef,
    writes: CustomValueWrite[],
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return this.write(record, origin, async (tx) => {
      const before = new Map(
        (await customFieldTables(tx, record).values()).map((row) => [
          row.field_id,
          row.value,
        ]),
      );
      const labels = await writeCustomValues(tx, record, writes);
      const customFields = writes
        .filter(
          ({ fieldId, value }) =>
            !isDeepStrictEqual(before.get(fieldId) ?? null, value),
        )
        .map(({ fieldId }) => ({
          id: fieldId,
          label: labels.get(fieldId) ?? "",
        }));
      return customFields.length > 0 ? { customFields } : null;
    });
  }

  /** Held, like in the triggers: a save waits, so its version and its fields
   *  are of the same one. */
  private holdTemplate(
    tx: Prisma.TransactionClient,
    { accountId }: RecordRef,
    templateId: string,
  ): Promise<unknown> {
    return tx.$queryRaw`
      SELECT 1 FROM custom_field_template
      WHERE id = ${templateId} AND account_id = ${accountId}
      FOR SHARE`;
  }

  private async linkOf(
    tx: Prisma.TransactionClient,
    record: RecordRef,
    templateId: string,
  ): Promise<LinkRow> {
    const links = await customFieldTables(tx, record).links();
    const link = links.find(({ template_id }) => template_id === templateId);
    if (!link) throw customTemplateNotFound();
    return link;
  }

  /** Holds the record while `run` writes, and logs the change it returns;
   *  false when there is no such record. */
  private async write(
    record: RecordRef,
    origin: ChangeOrigin,
    run: (
      tx: Prisma.TransactionClient,
    ) => Promise<CustomFieldsChangeDTO | null>,
  ): Promise<boolean> {
    const { kind, accountId, id } = record;
    try {
      return await inTransaction(async (tx) => {
        if (!(await customFieldTables(tx, record).lock())) return false;
        const payload = await run(tx);
        if (!payload) return true;
        await appendAccountEvents(tx, {
          accountId,
          origin,
          payload,
          ...(kind === "contact"
            ? { type: "contact.updated", contactId: id }
            : {
                type: "deal.updated",
                ...(await eventSubjectOf(tx, accountId, { dealId: id })),
              }),
        });
        return true;
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
