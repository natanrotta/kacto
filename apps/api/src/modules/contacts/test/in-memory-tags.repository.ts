import { randomUUID } from "node:crypto";
import type { TagColor } from "@kacto/shared-types";
import { tagLabelTaken } from "@modules/contacts/application/service/contact-errors";
import {
  Tag,
  type TagProps,
  type TagWithCount,
} from "@modules/contacts/domain/entity/tag.entity";
import type {
  FoundOrCreatedTag,
  ITagsRepository,
  TagPage,
  TagPageQuery,
} from "@modules/contacts/domain/repository/tags-repository.interface";

/** In-memory tags for specs, with the label unique per account whatever its
 *  case. `countOf` stands for the contacts that have each one. */
export class InMemoryTagsRepository implements ITagsRepository {
  async selectedTags(accountId: string, ids: string[]) {
    return [...this.rows.values()]
      .filter((t) => t.accountId === accountId && ids.includes(t.id))
      .map(({ id }) => ({ id }));
  }
  readonly rows = new Map<string, TagProps>();
  countOf: (tagId: string) => number = () => 0;

  seed(overrides: Partial<TagProps> = {}): Tag {
    const props: TagProps = {
      id: randomUUID(),
      accountId: "a",
      label: `Tag ${this.rows.size + 1}`,
      color: "blue",
      ...overrides,
    };
    this.rows.set(props.id, props);
    return new Tag(props);
  }

  private ofAccount(accountId: string): TagProps[] {
    return [...this.rows.values()].filter((row) => row.accountId === accountId);
  }

  private assertFree(accountId: string, label: string, id?: string): void {
    const taken = this.ofAccount(accountId).some(
      (row) => row.id !== id && row.label.toLowerCase() === label.toLowerCase(),
    );
    if (taken) throw tagLabelTaken();
  }

  async count(accountId: string) {
    return this.ofAccount(accountId).length;
  }
  async findWithCount(
    accountId: string,
    id: string,
  ): Promise<TagWithCount | null> {
    const row = this.rows.get(id);
    return row?.accountId === accountId
      ? { tag: new Tag(row), contactCount: this.countOf(id) }
      : null;
  }

  /** By label, then id (plain code-point order here; the specs use labels
   *  where it agrees with the database's). */
  async page(
    accountId: string,
    { search, after, limit, includeCount = true }: TagPageQuery,
  ): Promise<TagPage> {
    const compare = (
      a: { label: string; id: string },
      b: { label: string; id: string },
    ): number =>
      a.label !== b.label
        ? a.label < b.label
          ? -1
          : 1
        : a.id === b.id
          ? 0
          : a.id < b.id
            ? -1
            : 1;
    const rows = this.ofAccount(accountId)
      .filter(
        (row) =>
          !search || row.label.toLowerCase().includes(search.toLowerCase()),
      )
      .filter((row) => !after || compare(row, after) > 0)
      .sort(compare);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      tags: page.map((row) => ({
        tag: new Tag(row),
        ...(includeCount && { contactCount: this.countOf(row.id) }),
      })),
      next:
        rows.length > limit && last ? { label: last.label, id: last.id } : null,
    };
  }

  async findByIds(accountId: string, ids: string[]): Promise<Tag[]> {
    return this.ofAccount(accountId)
      .filter((row) => ids.includes(row.id))
      .map((row) => new Tag(row));
  }

  async create(
    accountId: string,
    data: { label: string; color: TagColor },
  ): Promise<Tag> {
    this.assertFree(accountId, data.label);
    return this.seed({ ...data, accountId });
  }

  async update(
    accountId: string,
    id: string,
    changes: { label?: string; color?: TagColor },
  ): Promise<Tag | null> {
    const row = this.rows.get(id);
    if (!row || row.accountId !== accountId) return null;
    if (changes.label) this.assertFree(accountId, changes.label, id);
    Object.assign(row, changes);
    return new Tag(row);
  }

  async delete(accountId: string, id: string): Promise<boolean> {
    const row = this.rows.get(id);
    if (!row || row.accountId !== accountId) return false;
    return this.rows.delete(id);
  }

  async findByLabels(accountId: string, labels: string[]): Promise<Tag[]> {
    const keys = new Set(labels.map((label) => label.toLowerCase()));
    return this.ofAccount(accountId)
      .filter((row) => keys.has(row.label.toLowerCase()))
      .map((row) => new Tag(row));
  }

  async findOrCreateByLabels(
    accountId: string,
    wanted: { label: string; color: TagColor }[],
    maxNew: number,
  ): Promise<FoundOrCreatedTag[]> {
    let created = 0;
    return wanted.flatMap(({ label, color }): FoundOrCreatedTag[] => {
      const found = this.ofAccount(accountId).find(
        (row) => row.label.toLowerCase() === label.toLowerCase(),
      );
      if (found) return [{ tag: new Tag(found), isNew: false }];
      if (created >= maxNew) return [];
      created += 1;
      return [{ tag: this.seed({ accountId, label, color }), isNew: true }];
    });
  }
}
