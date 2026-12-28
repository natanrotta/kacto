import { z } from "zod";
import type { ApplyMarketplaceModelRequestDTO } from "@pingo/shared-types";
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
      .object({ pipeline: pipelineNameField.optional() })
      .strict()
      .optional(),
    groupId: z.string().uuid().optional(),
  })
  .strict() satisfies z.ZodType<ApplyMarketplaceModelRequestDTO>;
