import { z } from "zod";
import type { ApplyMarketplaceModelRequestDTO } from "@pingo/shared-types";
import {
  agentNameField,
  agentReachField,
} from "@modules/ai-actions/application/dto/agent.dto";
import { templateNameField } from "@modules/custom-fields/application/dto/custom-field.dto";
import { emailTemplateNameField } from "@modules/email-marketing/application/dto/email-template.dto";
import { pipelineNameField } from "@modules/pipeline/application/dto/pipeline-group.dto";

export const MarketplaceModelParamSchema = z.object({
  key: z.string().min(1).max(80),
});

export const ApplyMarketplaceModelDTOSchema = z
  .object({
    // Not a UUID on purpose: over plain HTTP the browser cannot make one.
    requestId: z.string().trim().min(8).max(100),
    skip: z.array(z.string().min(1).max(200)).max(200).optional(),
    names: z
      .object({
        pipeline: pipelineNameField.optional(),
        fieldTemplate: templateNameField.optional(),
        emailTemplate: emailTemplateNameField.optional(),
        agent: agentNameField.optional(),
      })
      .strict()
      .optional(),
    groupId: z.string().uuid().optional(),
    autoLink: z.boolean().optional(),
    reach: agentReachField.optional(),
  })
  .strict() satisfies z.ZodType<ApplyMarketplaceModelRequestDTO>;
