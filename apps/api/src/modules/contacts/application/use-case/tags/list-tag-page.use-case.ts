import {
  readsCounts,
  type ContactReader,
} from "../../../domain/value-object/contact-access";
import { cursorScope, scopedCursor } from "@shared/util/page-cursor";
import { inject, injectable } from "tsyringe";
import type { TagPageDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITagsRepository } from "@modules/contacts/domain/repository/tags-repository.interface";
import type { PickerPageQuery } from "@shared/dto/common.dto";
import {
  decodeLabelCursor,
  encodeLabelCursor,
} from "@shared/util/label-cursor";

export interface ListTagPageInput extends PickerPageQuery {
  accountId: string;
  allowLegacyCursor?: boolean;
  includeCount?: boolean;
  reader?: ContactReader;
}

/** A page of the account's tags by label (A→Z), each with how many live
 *  contacts have it: for a picker. */
@injectable()
export class ListTagPageUseCase {
  constructor(
    @inject(DI_TOKENS.TagsRepository)
    private readonly tags: ITagsRepository,
  ) {}

  execute(input: ListTagPageInput): Promise<TagPageDTO> {
    return readTagPage(this.tags, input);
  }
}

export async function readTagPage(
  tags: ITagsRepository,
  {
    accountId,
    search,
    cursor,
    allowLegacyCursor,
    limit,
    includeCount: requestedCounts = true,
    reader,
  }: ListTagPageInput,
): Promise<TagPageDTO> {
  const includeCount = requestedCounts && readsCounts(reader);
  const position = scopedCursor(
    cursorScope("tags", accountId, search),
    allowLegacyCursor,
  );
  const page = await tags.page(accountId, {
    search,
    after: cursor ? decodeLabelCursor(position.decode(cursor)) : undefined,
    limit,
    includeCount,
  });
  return {
    tags: page.tags.map(({ tag, contactCount }) => ({
      ...tag.toJSON(),
      ...(includeCount && { contactCount }),
    })),
    nextCursor: page.next
      ? position.encode(encodeLabelCursor(page.next))
      : null,
  };
}
