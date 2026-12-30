import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import type { CustomTemplateWindow } from "@modules/custom-fields/domain/repository/custom-field-templates-repository.interface";

export async function matchingTemplateIds(
  accountId: string,
  {
    take,
    after,
    state,
    search,
    fieldType,
  }: CustomTemplateWindow & { search: string },
) {
  const term = search
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
  const matches = (field: Prisma.Sql) =>
    Prisma.sql`strpos(lower(regexp_replace(normalize(${field},NFD),${"[\u0300-\u036f]"},'','g')), ${term}) > 0`;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT t.id FROM custom_field_template t
    WHERE t.account_id=${accountId} AND t.deleted_at IS NULL
      ${state === "active" ? Prisma.sql`AND t.archived_at IS NULL` : state === "archived" ? Prisma.sql`AND t.archived_at IS NOT NULL` : Prisma.empty}
      ${after ? Prisma.sql`AND (t.name,t.id) > (${after.label},${after.id})` : Prisma.empty}
      ${
        fieldType
          ? Prisma.sql`AND EXISTS (
        SELECT 1 FROM custom_field f WHERE f.account_id=t.account_id AND f.template_id=t.id
          AND f.deleted_at IS NULL AND f.type=${fieldType}::custom_field_type
      )`
          : Prisma.empty
      }
      AND (${matches(Prisma.sql`t.name`)} OR ${matches(Prisma.sql`t.description`)} OR EXISTS (
        SELECT 1 FROM custom_field f WHERE f.account_id = t.account_id AND f.template_id=t.id
          AND f.deleted_at IS NULL AND ${matches(Prisma.sql`f.label`)}
      ))
    ORDER BY t.name,t.id LIMIT ${take}`;
  return rows.map((row) => row.id);
}
