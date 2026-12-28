import { z } from "zod";
import {
  MARKETPLACE_ACCESS,
  MARKETPLACE_AREAS,
  MARKETPLACE_KINDS,
  type MarketplaceKind,
} from "@pingo/shared-types";
import {
  ApplyMarketplaceModelDTOSchema,
  MarketplaceModelParamSchema,
} from "@modules/marketplace/application/dto/marketplace.dto";

/** The kinds a connection may apply: what asks for an ADMIN is not one. */
export const APPLICABLE_KINDS = MARKETPLACE_KINDS.filter(
  (kind) => !MARKETPLACE_ACCESS[kind].isAdminOnly,
) as [MarketplaceKind, ...MarketplaceKind[]];

export const MODELS_PAGE = { default: 30, max: 100 } as const;

const { key } = MarketplaceModelParamSchema.shape;

export const MarketplaceModelsListArgsSchema = z
  .object({
    kind: z.enum(APPLICABLE_KINDS).optional(),
    area: z.enum(MARKETPLACE_AREAS).optional(),
    search: z.string().trim().max(100).optional(),
    /** The key of the last model of the page before. */
    cursor: key.optional(),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MODELS_PAGE.max)
      .default(MODELS_PAGE.default),
  })
  .strict();

export const MarketplaceModelsGetArgsSchema = z.object({ key }).strict();

export const MarketplaceModelsApplyArgsSchema = z
  .object({
    key,
    // Each kind has its own rule for a name: the plan checks it.
    name: z.string().trim().min(1).max(200).optional(),
    skip: ApplyMarketplaceModelDTOSchema.shape.skip,
  })
  .strict();
