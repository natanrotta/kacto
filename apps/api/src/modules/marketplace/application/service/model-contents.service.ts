import { inject, injectable } from "tsyringe";
import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplaceFieldRoomDTO,
  MarketplacePartDTO,
} from "@pingo/shared-types";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import type { ModelContents } from "@modules/marketplace/domain/value-object/marketplace-model";
import { EmailPartsService } from "./email-parts.service";
import { FieldTemplatePartsService } from "./field-template-parts.service";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { PipelinePartService } from "./pipeline-part.service";
import { TagPackService } from "./tag-pack.service";

/** Every piece of a model, each by the service that knows its kind. */
@injectable()
export class ModelContentsService {
  constructor(
    @inject(PipelinePartService)
    private readonly pipelines: PipelinePartService,
    @inject(FieldTemplatePartsService)
    private readonly fieldTemplates: FieldTemplatePartsService,
    @inject(LostReasonPartsService)
    private readonly lostReasons: LostReasonPartsService,
    @inject(TagPackService) private readonly tags: TagPackService,
    @inject(EmailPartsService) private readonly emails: EmailPartsService,
  ) {}

  /** What `apply` would do now. */
  async plan(
    accountId: string,
    contents: ModelContents,
  ): Promise<{
    parts: MarketplacePartDTO[];
    fieldRoom?: MarketplaceFieldRoomDTO;
  }> {
    const { pipeline, lostReasons, tags } = contents;
    const [main, fields, ...others] = await Promise.all([
      pipeline ? this.pipelines.plan(accountId, pipeline) : [],
      this.fieldTemplates.plan(accountId, contents),
      this.lostReasons.plan(accountId, lostReasons),
      this.tags.plan(accountId, tags),
      this.emails.plan(accountId, contents.emails),
    ]);
    return {
      parts: [main, fields.parts, ...others].flat(),
      fieldRoom: fields.room,
    };
  }

  /** One after the other: they share the transaction of the application. */
  async apply(
    accountId: string,
    contents: ModelContents,
    {
      names,
      groupId,
      autoLink,
    }: Pick<ApplyMarketplaceModelRequestDTO, "names" | "groupId" | "autoLink">,
  ): Promise<AppliedPart[]> {
    const { pipeline, lostReasons, tags } = contents;
    const parts: AppliedPart[] = [];
    if (pipeline)
      parts.push(
        await this.pipelines.apply(accountId, pipeline, {
          name: names?.pipeline,
          groupId,
        }),
      );
    parts.push(
      ...(await this.fieldTemplates.apply(accountId, contents, {
        name: names?.fieldTemplate,
        autoLink,
      })),
    );
    parts.push(...(await this.lostReasons.apply(accountId, lostReasons)));
    parts.push(...(await this.tags.apply(accountId, tags)));
    parts.push(
      ...(await this.emails.apply(accountId, contents, names?.emailTemplate)),
    );
    return parts;
  }
}
