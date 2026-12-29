import type { TagColor } from "@pingo/shared-types";
import type { LabelPosition } from "@shared/util/label-cursor";
import type { Tag, TagWithCount } from "../entity/tag.entity";

export interface TagPageQuery {
  /** A piece of the label, any case. */
  search?: string;
  /** The last one of the previous page. */
  after?: LabelPosition;
  limit: number;
  includeCount?: boolean;
}

export interface TagPage {
  tags: { tag: Tag; contactCount?: number }[];
  /** Where the next page starts; null on the last one. */
  next: LabelPosition | null;
}

export interface FoundOrCreatedTag {
  tag: Tag;
  isNew: boolean;
}

/** A label is one tag's per account, whatever its case (409
 *  `TAG_LABEL_TAKEN`). */
export interface ITagsRepository {
  selectedTags(accountId: string, ids: string[]): Promise<{ id: string }[]>;
  count(accountId: string): Promise<number>;
  findWithCount(accountId: string, id: string): Promise<TagWithCount | null>;
  /** A page of them by label, then id, for a picker. */
  page(accountId: string, query: TagPageQuery): Promise<TagPage>;
  /** The ones the account has, of the ids given. */
  findByIds(accountId: string, ids: string[]): Promise<Tag[]>;
  create(
    accountId: string,
    data: { label: string; color: TagColor },
  ): Promise<Tag>;
  update(
    accountId: string,
    id: string,
    changes: { label?: string; color?: TagColor },
  ): Promise<Tag | null>;
  /** Takes it off every contact. */
  delete(accountId: string, id: string): Promise<boolean>;
  /** The ones with these labels, whatever their case. */
  findByLabels(accountId: string, labels: string[]): Promise<Tag[]>;
  /** The tags with these labels, whatever their case; the first `maxNew`
   *  missing ones are created with the color given, the others are left out.
   *  One the account already has keeps its color. */
  findOrCreateByLabels(
    accountId: string,
    wanted: { label: string; color: TagColor }[],
    maxNew: number,
  ): Promise<FoundOrCreatedTag[]>;
}
