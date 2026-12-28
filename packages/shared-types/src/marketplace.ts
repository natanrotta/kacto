import type { AccountSeatDTO } from "./auth.js";
import type { TagColor } from "./contacts.js";
import type { PlatformFeature } from "./features.js";

/** What a model of the marketplace creates in the account. */
export const MARKETPLACE_KINDS = ["pipeline", "lostReasons", "tags"] as const;

export type MarketplaceKind = (typeof MARKETPLACE_KINDS)[number];

/** Where in the business a model helps, to filter the catalog. */
export const MARKETPLACE_AREAS = [
  "sales",
  "service",
  "postSale",
  "marketing",
  "operations",
  "segment",
] as const;

export type MarketplaceArea = (typeof MARKETPLACE_AREAS)[number];

/** Applying a model asks for what its own screen asks to create the same
 *  thing: any of the features. */
export const MARKETPLACE_ACCESS = {
  pipeline: ["PIPELINE"],
  lostReasons: ["PIPELINE"],
  tags: ["TAGS"],
} as const satisfies Record<MarketplaceKind, readonly PlatformFeature[]>;

export function canUseMarketplaceKind(
  kind: MarketplaceKind,
  seat: Pick<AccountSeatDTO, "features">,
): boolean {
  return MARKETPLACE_ACCESS[kind].some((key) => seat.features.includes(key));
}

export interface MarketplaceStageDTO {
  name: string;
  color: TagColor;
}

export interface MarketplaceTagDTO {
  label: string;
  color: TagColor;
}

/** Only what the model has inside is there. */
export interface MarketplaceModelDTO {
  /** Stable: the applications of the account refer to it. */
  key: string;
  kind: MarketplaceKind;
  area: MarketplaceArea;
  name: string;
  description: string;
  /** The stages between Base and Concluído. */
  stages?: MarketplaceStageDTO[];
  lostReasons?: string[];
  tags?: MarketplaceTagDTO[];
  /** The last time someone of the account applied it. */
  lastApplied: { at: string; by: string | null } | null;
}

/** A piece of a model. `isNew` is false when the account already has it: the
 *  existing one is used as it is, color included. A pipeline is always new:
 *  its label is a name the account does not have yet. */
export type MarketplacePartDTO = {
  key: string;
  label: string;
  isNew: boolean;
} & (
  /** Every stage it is born with, Base first and Concluído last. */
  | { type: "pipeline"; stages: MarketplaceStageDTO[] }
  | { type: "lostReason" }
  | { type: "tag"; color: TagColor }
);

/** `GET /marketplace/models/:key`: what applying it would do now. */
export interface MarketplaceModelDetailDTO {
  model: Omit<MarketplaceModelDTO, "lastApplied">;
  parts: MarketplacePartDTO[];
}

/** `POST /marketplace/models/:key/apply`. */
export interface ApplyMarketplaceModelRequestDTO {
  /** One per intent: sent again, it answers the first application. */
  requestId: string;
  /** The keys of the pieces left out. */
  skip?: string[];
  /** By the key of the piece; without one, the name the preview suggests. */
  names?: { pipeline?: string };
  /** Where the pipeline goes; without one, the default group. */
  groupId?: string;
}

export interface MarketplaceApplicationDTO {
  id: string;
  modelKey: string;
  appliedAt: string;
  /** Each piece with the record it is in the account. */
  parts: (MarketplacePartDTO & { id: string })[];
}
