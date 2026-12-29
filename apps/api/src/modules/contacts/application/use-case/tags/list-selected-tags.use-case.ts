import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITagsRepository } from "../../../domain/repository/tags-repository.interface";
@injectable()
export class ListSelectedTagsUseCase {
  constructor(
    @inject(DI_TOKENS.TagsRepository)
    private readonly store: Pick<ITagsRepository, "selectedTags">,
  ) {}
  execute(accountId: string, ids: string) {
    return this.store.selectedTags(accountId, [...new Set(ids.split(","))]);
  }
}
