import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { CreateCustomFieldTemplateUseCase } from "@modules/custom-fields/application/use-case/templates";
import { InMemoryCustomFieldTemplatesRepository } from "@modules/custom-fields/test/in-memory-custom-field-templates.repository";
import { CreateEmailTemplateUseCase } from "@modules/email-marketing/application/use-case/templates";
import { InMemoryEmailTemplatesRepository } from "@modules/email-marketing/test/in-memory-email-templates.repository";
import { EmailPartsService } from "@modules/marketplace/application/service/email-parts.service";
import { FieldTemplatePartsService } from "@modules/marketplace/application/service/field-template-parts.service";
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
  const fieldTemplates = new InMemoryCustomFieldTemplatesRepository();
  const reasons = new InMemoryLostReasonsRepository();
  const emails = new InMemoryEmailTemplatesRepository();
  const { groups, pipelines, stages } = pipelineWorld();
  const contents = new ModelContentsService(
    new PipelinePartService(
      pipelines,
      new CreatePipelineUseCase(groups, pipelines),
    ),
    new FieldTemplatePartsService(
      fieldTemplates,
      new CreateCustomFieldTemplateUseCase(fieldTemplates),
    ),
    new LostReasonPartsService(reasons),
    new TagPackService(tags),
    new EmailPartsService(emails, new CreateEmailTemplateUseCase(emails)),
  );
  return {
    contents,
    fieldTemplates,
    tags,
    reasons,
    emails,
    groups,
    pipelines,
    stages,
  };
}
