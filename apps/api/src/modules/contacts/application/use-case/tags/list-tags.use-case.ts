import { inject, injectable } from "tsyringe";
import type { ContactReader } from "../../../domain/value-object/contact-access";
import {
  PAGE_SIZE,
  type CursorPage,
  type TagDTO,
  type TagWithCountDTO,
} from "@pingo/shared-types";
import type { PageQuery } from "@shared/util/created-page";
import { readTagPage } from "./list-tag-page.use-case";
import { DI_TOKENS } from "@core/container/tokens";
import { tagWithCountToJSON } from "@modules/contacts/domain/entity/tag.entity";
import type { ITagsRepository } from "@modules/contacts/domain/repository/tags-repository.interface";

/** The account's tags by label, each with how many live contacts have it. */
@injectable()
export class ListTagsUseCase {
  constructor(
    @inject(DI_TOKENS.TagsRepository)
    private readonly tags: ITagsRepository,
  ) {}

  async execute(
    accountId: string,
    reader: undefined,
    query?: PageQuery,
  ): Promise<CursorPage<TagWithCountDTO>>;
  async execute(
    accountId: string,
    reader?: ContactReader,
    query?: PageQuery,
  ): Promise<CursorPage<TagDTO>>;
  async execute(
    accountId: string,
    reader?: ContactReader,
    query: PageQuery = {},
  ): Promise<CursorPage<TagDTO>> {
    const limit = query.limit ?? PAGE_SIZE;
    const page = await readTagPage(this.tags, {
      accountId,
      reader,
      cursor: query.cursor,
      limit,
    });
    return {
      items: page.tags,
      meta: { mode: "cursor", limit, nextCursor: page.nextCursor },
    };
  }

  async overview(accountId: string, limit: number) {
    const { items, meta } = await this.execute(accountId, undefined, { limit });
    const total = meta.nextCursor
      ? await this.tags.count(accountId)
      : items.length;
    return { items, total };
  }

  async find(accountId: string, id: string) {
    const row = await this.tags.findWithCount(accountId, id);
    return row && tagWithCountToJSON(row);
  }

  async labels(accountId: string, ids: string[]) {
    const tags = await this.tags.findByIds(accountId, ids);
    return tags.map((tag) => tag.toJSON().label).sort();
  }
}
