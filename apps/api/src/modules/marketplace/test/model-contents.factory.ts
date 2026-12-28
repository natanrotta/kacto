import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { LostReasonPartsService } from "@modules/marketplace/application/service/lost-reason-parts.service";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import { PipelinePartService } from "@modules/marketplace/application/service/pipeline-part.service";
import { TagPackService } from "@modules/marketplace/application/service/tag-pack.service";
import { CreatePipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { InMemoryLostReasonsRepository } from "@modules/pipeline/test/in-memory-lost-reasons.repository";
import { pipelineWorld } from "@modules/pipeline/test/pipeline-world";

/** The service that plans and writes every piece, over in-memory
 *  repositories. */
export function modelContents() {
  const tags = new InMemoryTagsRepository();
  const reasons = new InMemoryLostReasonsRepository();
  const { groups, pipelines, stages } = pipelineWorld();
  const contents = new ModelContentsService(
    new PipelinePartService(
      pipelines,
      new CreatePipelineUseCase(groups, pipelines),
    ),
    new LostReasonPartsService(reasons),
    new TagPackService(tags),
  );
  return { contents, tags, reasons, groups, pipelines, stages };
}
