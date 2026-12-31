import { inject, injectable } from "tsyringe";
import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplaceModelDetailDTO,
} from "@kacto/shared-types";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import type { ModelContents } from "@modules/marketplace/domain/value-object/marketplace-model";
import { AgentPartsService } from "./agent-parts.service";
import { EmailPartsService } from "./email-parts.service";
import { FieldTemplatePartsService } from "./field-template-parts.service";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { PipelinePartsService } from "./pipeline-parts.service";
import { TagPackService } from "./tag-pack.service";

/** Every piece of a model, each by the service that knows its kind. */
@injectable()
export class ModelContentsService {
  constructor(
    @inject(PipelinePartsService)
    private readonly pipelines: PipelinePartsService,
    @inject(FieldTemplatePartsService)
    private readonly fieldTemplates: FieldTemplatePartsService,
    @inject(LostReasonPartsService)
    private readonly lostReasons: LostReasonPartsService,
    @inject(TagPackService) private readonly tags: TagPackService,
    @inject(EmailPartsService) private readonly emails: EmailPartsService,
    @inject(AgentPartsService) private readonly agents: AgentPartsService,
  ) {}

  /** What `apply` would do now. */
  async plan(
    accountId: string,
    contents: ModelContents,
  ): Promise<
    Pick<MarketplaceModelDetailDTO, "parts" | "fieldRoom" | "agentRoom">
  > {
    const [pipelines, fields, lostReasons, tags, emails, agents] =
      await Promise.all([
        this.pipelines.plan(accountId, contents.pipelines, contents.previous),
        this.fieldTemplates.plan(accountId, contents),
        this.lostReasons.plan(accountId, contents.lostReasons),
        this.tags.plan(accountId, contents.tags),
        this.emails.plan(accountId, contents.emails, contents.previous),
        this.agents.plan(accountId, contents.agents, contents.previous),
      ]);
    return {
      parts: [
        pipelines,
        fields.parts,
        lostReasons,
        tags,
        emails,
        agents.parts,
      ].flat(),
      fieldRoom: fields.room,
      agentRoom: agents.room,
    };
  }

  /** One after the other: they share the transaction of the application. */
  async apply(
    by: { accountId: string; userId: string | null },
    contents: ModelContents,
    {
      names,
      groupId,
      autoLink,
      reach,
    }: Pick<
      ApplyMarketplaceModelRequestDTO,
      "names" | "groupId" | "autoLink" | "reach"
    >,
  ): Promise<AppliedPart[]> {
    const { accountId } = by;
    const pipelines = await this.pipelines.apply(accountId, contents, {
      name: names?.pipeline,
      groupId,
    });
    const idOf = new Map(pipelines.map(({ key, id }) => [key, id]));
    return [
      ...pipelines,
      ...(await this.fieldTemplates.apply(accountId, contents, {
        name: names?.fieldTemplate,
        autoLink,
      })),
      ...(await this.lostReasons.apply(accountId, contents.lostReasons)),
      ...(await this.tags.apply(accountId, contents.tags)),
      ...(await this.emails.apply(accountId, contents, names?.emailTemplate)),
      ...(await this.agents.apply(
        by,
        contents,
        { name: names?.agent, reach },
        (key) => idOf.get(key),
      )),
    ];
  }
}
