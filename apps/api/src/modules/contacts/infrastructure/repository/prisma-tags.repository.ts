import { selectedTags } from "./selected-tags";
import { bounded } from "@core/database/bounded-read";
import { bulkClient } from "@core/database/transaction";
import { injectable } from "tsyringe";
import type { TagColor } from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma, type tag as PrismaTag } from "@generated/prisma/client";
import { tagLabelTaken } from "@modules/contacts/application/service/contact-errors";
import {
  Tag,
  type TagWithCount,
} from "@modules/contacts/domain/entity/tag.entity";
import type {
  FoundOrCreatedTag,
  ITagsRepository,
  TagPage,
  TagPageQuery,
} from "@modules/contacts/domain/repository/tags-repository.interface";
import { likeLiteral } from "@shared/util/search-terms";

const isPrismaCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** How many live contacts have each tag. */
const LIVE_CONTACT_COUNT = {
  _count: {
    select: { contacts: { where: { contact: { deleted_at: null } } } },
  },
} as const satisfies Prisma.tagInclude;

@injectable()
export class PrismaTagsRepository implements ITagsRepository {
  selectedTags = selectedTags;
  private toEntity(
    row: Pick<PrismaTag, "id" | "account_id" | "color" | "label">,
  ): Tag {
    return new Tag({
      id: row.id,
      accountId: row.account_id,
      label: row.label,
      color: row.color,
    });
  }

  async count(accountId: string): Promise<number> {
    try {
      return await prisma.tag.count({
        where: { deleted_at: null, account_id: accountId },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  async findWithCount(
    accountId: string,
    id: string,
  ): Promise<TagWithCount | null> {
    try {
      const row = await bulkClient().tag.findFirst({
        where: { deleted_at: null, account_id: accountId, id },
        include: LIVE_CONTACT_COUNT,
      });
      return row
        ? { tag: this.toEntity(row), contactCount: row._count.contacts }
        : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async page(
    accountId: string,
    { search, after, limit, includeCount = true }: TagPageQuery,
  ): Promise<TagPage> {
    try {
      const comparison = after
        ? Prisma.sql`AND (t.label,t.id) > (${after.label},${after.id})`
        : Prisma.empty;
      const term = search
        ? Prisma.sql`AND t.label ILIKE ${"%" + likeLiteral(search) + "%"}`
        : Prisma.empty;
      const count = includeCount
        ? Prisma.sql`,(SELECT count(*)::int FROM contact_tag ct
        JOIN contact c ON c.account_id=ct.account_id AND c.id=ct.contact_id
        WHERE ct.account_id=t.account_id AND ct.tag_id=t.id AND c.deleted_at IS NULL) AS "contactCount"`
        : Prisma.empty;
      const rows = await bounded(
        (tx) => tx.$queryRaw<
          (Pick<PrismaTag, "id" | "account_id" | "color" | "label"> & {
            contactCount?: number;
          })[]
        >`
         SELECT t.id,t.account_id,t.color,t.label ${count}
         FROM tag t
         WHERE t.deleted_at IS NULL AND t.account_id=${accountId} ${comparison} ${term}
         ORDER BY t.label,t.id
         LIMIT ${limit + 1}
      `,
      );
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return {
        tags: page.map((row) => ({
          tag: this.toEntity(row),
          contactCount: row.contactCount,
        })),
        next:
          rows.length > limit && last
            ? { label: last.label, id: last.id }
            : null,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findByIds(accountId: string, ids: string[]): Promise<Tag[]> {
    if (ids.length === 0) return [];
    try {
      const rows = await bulkClient().tag.findMany({
        where: { deleted_at: null, account_id: accountId, id: { in: ids } },
      });
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async create(
    accountId: string,
    data: { label: string; color: TagColor },
  ): Promise<Tag> {
    try {
      const row = await prisma.tag.create({
        data: { account_id: accountId, ...data },
      });
      return this.toEntity(row);
    } catch (error) {
      // `tag_live_label_key` is the only unique a new tag can break.
      if (isPrismaCode(error, "P2002")) throw tagLabelTaken();
      throw mapPrismaError(error);
    }
  }

  async update(
    accountId: string,
    id: string,
    changes: { label?: string; color?: TagColor },
  ): Promise<Tag | null> {
    try {
      const row = await prisma.tag.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: changes,
      });
      return this.toEntity(row);
    } catch (error) {
      if (isPrismaCode(error, "P2025")) return null;
      if (isPrismaCode(error, "P2002")) throw tagLabelTaken();
      throw mapPrismaError(error);
    }
  }

  async delete(accountId: string, id: string): Promise<boolean> {
    try {
      const { count } = await prisma.tag.updateMany({
        data: { deleted_at: new Date() },
        where: { deleted_at: null, id, account_id: accountId },
      });
      return count > 0;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findByLabels(accountId: string, labels: string[]): Promise<Tag[]> {
    if (labels.length === 0) return [];
    try {
      // The same expression as `tag_live_label_key`, on both sides: JavaScript
      // lowercases some alphabets another way.
      const rows = await bulkClient().$queryRaw<PrismaTag[]>`
        SELECT * FROM tag
        WHERE deleted_at IS NULL AND account_id = ${accountId} AND lower(label) IN (
          SELECT lower(wanted) FROM unnest(${labels}::text[]) AS wanted)`;
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findOrCreateByLabels(
    accountId: string,
    wanted: { label: string; color: TagColor }[],
    maxNew: number,
  ): Promise<FoundOrCreatedTag[]> {
    const labels = wanted.map(({ label }) => label);
    const existing = await this.findByLabels(accountId, labels);
    const have = new Set(existing.map((tag) => tag.label.toLowerCase()));
    const missing = wanted
      .filter(({ label }) => !have.has(label.toLowerCase()))
      .slice(0, maxNew);
    if (missing.length === 0)
      return existing.map((tag) => ({ tag, isNew: false }));
    try {
      // Someone else may create the same label meanwhile: theirs stays.
      const created = await bulkClient().tag.createManyAndReturn({
        data: missing.map(({ label, color }) => ({
          account_id: accountId,
          label,
          color,
        })),
        skipDuplicates: true,
        select: { id: true },
      });
      const ours = new Set(created.map(({ id }) => id));
      const all = await this.findByLabels(accountId, labels);
      return all.map((tag) => ({ tag, isNew: ours.has(tag.id) }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
