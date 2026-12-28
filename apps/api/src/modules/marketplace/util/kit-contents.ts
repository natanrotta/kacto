import { accountEventKind } from "@pingo/shared-types";
import type {
  MarketplaceAgent,
  MarketplaceModel,
} from "@modules/marketplace/domain/value-object/marketplace-model";

/** The first one of each name, whatever the case. */
function distinct<Piece>(pieces: Piece[], nameOf: (piece: Piece) => string) {
  const byName = new Map<string, Piece>();
  for (const piece of pieces) {
    const name = nameOf(piece).toLowerCase();
    if (!byName.has(name)) byName.set(name, piece);
  }
  return [...byName.values()];
}

/** One that hears about contacts too is not kept to some pipelines: it would
 *  not hear of a contact with no deal. One that only works on what is given to
 *  it has no use for them. */
function isKeptToPipelines({
  hears,
  hearsUnassigned,
}: MarketplaceAgent): boolean {
  const kinds = hears.map(accountEventKind);
  return (
    hearsUnassigned &&
    kinds.includes("deal") &&
    !kinds.includes("contact") &&
    !kinds.includes("email")
  );
}

/**
 * What the models have inside, all together. Each agent that hears about deals
 * follows the pipelines of the kit it goes with or, when it goes with none, all
 * of them.
 */
export function kitContents(
  models: MarketplaceModel[],
): Omit<MarketplaceModel, "key" | "kind" | "area" | "name" | "description"> {
  const pipelines = models.flatMap((model) => model.pipelines ?? []);
  const followed = (pairs: string[]): string[] => {
    const own = models
      .filter(({ key }) => pairs.includes(key))
      .flatMap((model) => model.pipelines ?? []);
    return (own.length > 0 ? own : pipelines).map(({ name }) => name);
  };
  return {
    pipelines,
    fieldTemplates: distinct(
      models.flatMap((model) => model.fieldTemplates ?? []),
      ({ name }) => name,
    ),
    lostReasons: distinct(
      models.flatMap((model) => model.lostReasons ?? []),
      (label) => label,
    ),
    tags: distinct(
      models.flatMap((model) => model.tags ?? []),
      ({ label }) => label,
    ),
    emails: distinct(
      models.flatMap((model) => model.emails ?? []),
      ({ name }) => name,
    ),
    agents: models
      .flatMap((model) => model.agents ?? [])
      .map((agent) =>
        isKeptToPipelines(agent)
          ? { ...agent, follows: followed(agent.pairs) }
          : agent,
      ),
  };
}
