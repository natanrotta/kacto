import { inject, injectable } from "tsyringe";
import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplacePartDTO,
} from "@pingo/shared-types";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import type { ModelContents } from "@modules/marketplace/domain/value-object/marketplace-model";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { PipelinePartService } from "./pipeline-part.service";
import { TagPackService } from "./tag-pack.service";

/** Every piece of a model, each by the service that knows its kind. */
@injectable()
export class ModelContentsService {
  constructor(
    @inject(PipelinePartService)
    private readonly pipelines: PipelinePartService,
    @inject(LostReasonPartsService)
    private readonly lostReasons: LostReasonPartsService,
    @inject(TagPackService) private readonly tags: TagPackService,
  ) {}

  /** What `apply` would do now. */
  async plan(
    accountId: string,
    { pipeline, lostReasons, tags }: ModelContents,
  ): Promise<MarketplacePartDTO[]> {
    const parts = await Promise.all([
      pipeline ? this.pipelines.plan(accountId, pipeline) : [],
      this.lostReasons.plan(accountId, lostReasons),
      this.tags.plan(accountId, tags),
    ]);
    return parts.flat();
  }

  /** One after the other: they share the transaction of the application. */
  async apply(
    accountId: string,
    { pipeline, lostReasons, tags }: ModelContents,
    {
      names,
      groupId,
    }: Pick<ApplyMarketplaceModelRequestDTO, "names" | "groupId">,
  ): Promise<AppliedPart[]> {
    const parts: AppliedPart[] = [];
    if (pipeline)
      parts.push(
        await this.pipelines.apply(accountId, pipeline, {
          name: names?.pipeline,
          groupId,
        }),
      );
    parts.push(...(await this.lostReasons.apply(accountId, lostReasons)));
    parts.push(...(await this.tags.apply(accountId, tags)));
    return parts;
  }
}
