import type { AccountSeatDTO } from "./auth.js";
import type { TagColor } from "./contacts.js";
import type { PlatformFeature } from "./features.js";

/** What a model of the marketplace creates in the account. */
export const MARKETPLACE_KINDS = ["tags"] as const;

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
  tags: ["TAGS"],
} as const satisfies Record<MarketplaceKind, readonly PlatformFeature[]>;

export function canUseMarketplaceKind(
  kind: MarketplaceKind,
  seat: Pick<AccountSeatDTO, "features">,
): boolean {
  return MARKETPLACE_ACCESS[kind].some((key) => seat.features.includes(key));
}

export interface MarketplaceModelDTO {
  /** Stable: the applications of the account refer to it. */
  key: string;
  kind: MarketplaceKind;
  area: MarketplaceArea;
  name: string;
  description: string;
  tags: { label: string; color: TagColor }[];
  /** The last time someone of the account applied it. */
  lastApplied: { at: string; by: string | null } | null;
}

/** A piece of a model. `isNew` is false when the account already has it: the
 *  existing one is used as it is, color included. */
export interface MarketplacePartDTO {
  key: string;
  type: "tag";
  label: string;
  color: TagColor;
  isNew: boolean;
}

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
}

export interface MarketplaceApplicationDTO {
  id: string;
  modelKey: string;
  appliedAt: string;
  /** Each piece with the record it is in the account. */
  parts: (MarketplacePartDTO & { id: string })[];
}
