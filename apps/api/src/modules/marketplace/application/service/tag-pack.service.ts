import { inject, injectable } from "tsyringe";
import type {
  MarketplacePartDTO,
  MarketplaceTagDTO,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ITagsRepository } from "@modules/contacts/domain/repository/tags-repository.interface";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import { tagPart } from "@modules/marketplace/domain/value-object/marketplace-model";

/** Tags of a model over the ones the account has: an existing one is reused,
 *  whatever its case, and keeps its color. */
@injectable()
export class TagPackService {
  constructor(
    @inject(DI_TOKENS.TagsRepository) private readonly tags: ITagsRepository,
  ) {}

  /** What `apply` would do now. */
  async plan(
    accountId: string,
    wanted: MarketplaceTagDTO[],
  ): Promise<MarketplacePartDTO[]> {
    const existing = await this.tags.findByLabels(
      accountId,
      wanted.map(({ label }) => label),
    );
    const byKey = new Map(
      existing.map((tag) => [tagPart(tag.label), tag.toJSON()]),
    );
    return wanted.map(({ label, color }) => {
      const key = tagPart(label);
      const found = byKey.get(key);
      return {
        key,
        type: "tag",
        label: found?.label ?? label,
        color: found?.color ?? color,
        isNew: !found,
      };
    });
  }

  async apply(
    accountId: string,
    wanted: MarketplaceTagDTO[],
  ): Promise<AppliedPart[]> {
    const tags = await this.tags.findOrCreateByLabels(
      accountId,
      wanted,
      wanted.length,
    );
    const byKey = new Map(
      tags.map(({ tag, isNew }) => [
        tagPart(tag.label),
        { ...tag.toJSON(), isNew },
      ]),
    );
    // In the order of the model, not of the database.
    return wanted.flatMap(({ label }) => {
      const key = tagPart(label);
      const found = byKey.get(key);
      return found ? [{ key, type: "tag" as const, ...found }] : [];
    });
  }
}
