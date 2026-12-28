import type { AccountSeatDTO } from "./auth.js";
import type { TagColor } from "./contacts.js";
import type { CustomFieldType } from "./custom-fields.js";
import type { EmailBodyDTO, EmailFormat } from "./email-marketing.js";
import type { PlatformFeature } from "./features.js";

/** What a model of the marketplace creates in the account. */
export const MARKETPLACE_KINDS = [
  "pipeline",
  "customFields",
  "lostReasons",
  "tags",
  "emails",
] as const;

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

/** What an e-mail is for, to filter them. */
export const MARKETPLACE_EMAIL_INTENTS = [
  "capture",
  "question",
  "attract",
  "sell",
  "dates",
  "event",
  "resume",
  "care",
  "feedback",
  "notice",
] as const;

export type MarketplaceEmailIntent = (typeof MARKETPLACE_EMAIL_INTENTS)[number];

/** Applying a model asks for what its own screen asks to create the same
 *  thing: any of the features. */
export const MARKETPLACE_ACCESS = {
  pipeline: ["PIPELINE"],
  customFields: ["CONTACTS", "PIPELINE"],
  lostReasons: ["PIPELINE"],
  tags: ["TAGS"],
  emails: ["EMAIL_MARKETING"],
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

export interface MarketplaceFieldDTO {
  label: string;
  type: CustomFieldType;
  /** Only of the two option types. */
  options?: string[];
}

/** A model of custom fields, for contacts or for deals. */
export interface MarketplaceFieldTemplateDTO {
  name: string;
  description: string;
  record: "contact" | "deal";
  /** Asks for a document, health, income or a minor's data. */
  isSensitive?: true;
  fields: MarketplaceFieldDTO[];
}

/** An e-mail without its body, which only the preview of its model has. */
export interface MarketplaceEmailDTO {
  name: string;
  subject: string;
  format: EmailFormat;
  /** In a series, the day it is best sent. */
  day?: number;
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
  fieldTemplates?: MarketplaceFieldTemplateDTO[];
  lostReasons?: string[];
  tags?: MarketplaceTagDTO[];
  /** More than one is a series, in the order to send them. */
  emails?: MarketplaceEmailDTO[];
  /** Of a model of e-mails. */
  intent?: MarketplaceEmailIntent;
  /** The last time someone of the account applied it. */
  lastApplied: { at: string; by: string | null } | null;
}

/** A piece of a model. `isNew` is false when the account already has it: the
 *  existing one is used as it is, color included, archived or not. What the model itself is (a
 *  pipeline, a model of custom fields) is always new, and so is every e-mail:
 *  its label is a name the account does not have yet. */
export type MarketplacePartDTO = {
  key: string;
  label: string;
  isNew: boolean;
  /** The seat cannot create this kind of thing: it stays out, and whether the
   *  account has it is not told. */
  isBlocked?: true;
} &
  /** Every stage it is born with, Base first and Concluído last. */
  (
    | { type: "pipeline"; stages: MarketplaceStageDTO[] }
    | ({
        type: "fieldTemplate";
        /** The one the account has is out of use. */
        isArchived?: true;
      } & Omit<MarketplaceFieldTemplateDTO, "name">)
    | { type: "lostReason" }
    | { type: "tag"; color: TagColor }
    | ({
        type: "email";
        /** Only in the preview: once applied, the template has it. */
        body?: EmailBodyDTO;
      } & Omit<MarketplaceEmailDTO, "name">)
  );

/** A piece is created by who can apply a model of this kind. */
export const MARKETPLACE_PART_KINDS = {
  pipeline: "pipeline",
  fieldTemplate: "customFields",
  lostReason: "lostReasons",
  tag: "tags",
  email: "emails",
} as const satisfies Record<MarketplacePartDTO["type"], MarketplaceKind>;

/** How many more models of custom fields fit: in the account, and linked by
 *  themselves to every new contact or deal. */
export interface MarketplaceFieldRoomDTO {
  account: number;
  contact: number;
  deal: number;
}

/** `GET /marketplace/models/:key`: what applying it would do now. */
export interface MarketplaceModelDetailDTO {
  model: Omit<MarketplaceModelDTO, "lastApplied">;
  parts: MarketplacePartDTO[];
  /** When it has custom fields inside. */
  fieldRoom?: MarketplaceFieldRoomDTO;
}

/** `POST /marketplace/models/:key/apply`. */
export interface ApplyMarketplaceModelRequestDTO {
  /** One per intent: sent again, it answers the first application. */
  requestId: string;
  /** The keys of the pieces left out. */
  skip?: string[];
  /** Of what the model itself is; without one, the name the preview
   *  suggests. A series keeps the names of its e-mails. */
  names?: { pipeline?: string; fieldTemplate?: string; emailTemplate?: string };
  /** Where the pipeline goes; without one, the default group. */
  groupId?: string;
  /** Links the model of custom fields by itself to every new contact, or
   *  deal, of the account. Only when the model is one. */
  autoLink?: boolean;
}

export interface MarketplaceApplicationDTO {
  id: string;
  modelKey: string;
  appliedAt: string;
  /** Each piece with the record it is in the account. */
  parts: (MarketplacePartDTO & { id: string })[];
}
