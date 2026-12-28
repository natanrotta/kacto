import type {
  MarketplaceModelDTO,
  MarketplaceStageDTO,
  MarketplaceTagDTO,
} from "@pingo/shared-types";

/** A model of the catalog: the same for every account, and kept in code. A
 *  tag has one color in every model that has it. */
export type MarketplaceModel = Omit<MarketplaceModelDTO, "lastApplied">;

/** The key of each piece of a model: what the preview and the request name it
 *  by. A label is the same piece whatever its case. */
export const PIPELINE_PART = "pipeline";
export const lostReasonPart = (label: string): string =>
  `reason:${label.toLowerCase()}`;
export const tagPart = (label: string): string => `tag:${label.toLowerCase()}`;

/** What is in a model, by kind of piece. */
export interface ModelContents {
  pipeline: { name: string; stages: MarketplaceStageDTO[] } | null;
  lostReasons: string[];
  tags: MarketplaceTagDTO[];
}

/** The pieces of a model but the ones left out. */
export function contentsOf(
  { name, stages, lostReasons = [], tags = [] }: MarketplaceModel,
  skip: readonly string[] = [],
): ModelContents {
  const isLeft = (key: string) => skip.includes(key);
  return {
    pipeline: stages && !isLeft(PIPELINE_PART) ? { name, stages } : null,
    lostReasons: lostReasons.filter((label) => !isLeft(lostReasonPart(label))),
    tags: tags.filter(({ label }) => !isLeft(tagPart(label))),
  };
}

export const isEmpty = (contents: ModelContents): boolean =>
  !contents.pipeline &&
  contents.lostReasons.length === 0 &&
  contents.tags.length === 0;
