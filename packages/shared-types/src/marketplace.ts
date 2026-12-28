import type { AgentEventType, AgentReachDTO } from "./agent-queue.js";
import type { AgentPolicy } from "./ai-actions.js";
import type { AccountSeatDTO } from "./auth.js";
import type { TagColor } from "./contacts.js";
import type { CustomFieldType } from "./custom-fields.js";
import type { EmailBodyDTO, EmailFormat } from "./email-marketing.js";
import type { PlatformFeature } from "./features.js";

/** What a model of the marketplace creates in the account. */
export const MARKETPLACE_KINDS = [
  "kits",
  "pipeline",
  "customFields",
  "lostReasons",
  "tags",
  "emails",
  "agents",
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

/** What an agent is for, which gives it its policy. */
export const MARKETPLACE_AGENT_PROFILES = [
  "sales",
  "service",
  "email",
  "records",
  "readOnly",
] as const;

export type MarketplaceAgentProfile =
  (typeof MARKETPLACE_AGENT_PROFILES)[number];

/** Applying a model asks for what its own screen asks to create the same
 *  thing: any of the features and, for some, an ADMIN. Every kit has a
 *  pipeline at its heart. */
export const MARKETPLACE_ACCESS: Readonly<
  Record<
    MarketplaceKind,
    { features: readonly PlatformFeature[]; isAdminOnly?: true }
  >
> = {
  kits: { features: ["PIPELINE"] },
  pipeline: { features: ["PIPELINE"] },
  customFields: { features: ["CONTACTS", "PIPELINE"] },
  lostReasons: { features: ["PIPELINE"] },
  tags: { features: ["TAGS"] },
  emails: { features: ["EMAIL_MARKETING"] },
  agents: { features: ["AI_ACTIONS"], isAdminOnly: true },
};

export function canUseMarketplaceKind(
  kind: MarketplaceKind,
  seat: Pick<AccountSeatDTO, "features" | "role">,
): boolean {
  const { features, isAdminOnly } = MARKETPLACE_ACCESS[kind];
  return (
    features.some((key) => seat.features.includes(key)) &&
    (!isAdminOnly || seat.role === "ADMIN")
  );
}

export interface MarketplaceStageDTO {
  name: string;
  color: TagColor;
}

export interface MarketplacePipelineDTO {
  name: string;
  /** The ones between Base and Concluído. */
  stages: MarketplaceStageDTO[];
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

/** An agent without its text and its policy, which only the preview of its
 *  model has. */
export interface MarketplaceAgentDTO {
  name: string;
  description: string;
  profile: MarketplaceAgentProfile;
  /** Besides what became of what it asked for, which every agent hears. */
  hears: AgentEventType[];
  /** Also of what is with nobody. Without it, it works on what is given to
   *  it. */
  hearsUnassigned: boolean;
  /** Part of its work is by the clock: the person schedules it in the system
   *  that is connected. */
  isTimed?: true;
  /** Its text has parts in brackets that the account fills in. */
  hasBlanks?: true;
  /** The modules it works with. */
  needs: PlatformFeature[];
  /** The keys of the models it goes with. */
  pairs: string[];
}

/** Only what the model has inside is there. */
export interface MarketplaceModelDTO {
  /** Stable: the applications of the account refer to it. */
  key: string;
  kind: MarketplaceKind;
  area: MarketplaceArea;
  name: string;
  description: string;
  /** More than one only in a kit. */
  pipelines?: MarketplacePipelineDTO[];
  fieldTemplates?: MarketplaceFieldTemplateDTO[];
  lostReasons?: string[];
  tags?: MarketplaceTagDTO[];
  /** More than one is a series, in the order to send them. */
  emails?: MarketplaceEmailDTO[];
  agents?: MarketplaceAgentDTO[];
  /** Of a model of e-mails. */
  intent?: MarketplaceEmailIntent;
  /** The current installation, or null if the model is not in use. */
  lastApplied: { at: string; by: string | null } | null;
}

/** A piece of a model. `isNew` is false when the account already has it: the
 *  existing record is reused without editing it, even if archived. */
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
    | ({
        type: "agent";
        /** In a kit, the keys of its pipelines that the agent follows. */
        follows?: string[];
        /** Only in the preview: how it works. */
        setup?: { policy: AgentPolicy; instructions: string };
        /** Once applied: its address is made of it. */
        agentKey?: string;
      } & Omit<MarketplaceAgentDTO, "name">)
  );

/** A piece is created by who can apply a model of this kind. */
export const MARKETPLACE_PART_KINDS = {
  pipeline: "pipeline",
  fieldTemplate: "customFields",
  lostReason: "lostReasons",
  tag: "tags",
  email: "emails",
  agent: "agents",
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
  /** A snapshot of the last installation, limited to modules still accessible
   * to this seat. Names are the ones chosen at installation time. */
  lastInstallation?: {
    appliedAt: string;
    items: Pick<
      MarketplaceApplicationDTO["parts"][number],
      "id" | "type" | "label" | "isNew"
    >[];
  };
  /** When it has custom fields inside. */
  fieldRoom?: MarketplaceFieldRoomDTO;
  /** When it has agents inside: how many more fit in the account. */
  agentRoom?: number;
}

/** `POST /marketplace/models/:key/apply`. */
export interface ApplyMarketplaceModelRequestDTO {
  /** One per intent: sent again, it answers the first application. */
  requestId: string;
  /** The keys of the pieces left out. */
  skip?: string[];
  /** Of what the model itself is; without one, the name the preview
   *  suggests. A series keeps the names of its e-mails, and a kit those of
   *  everything inside. */
  names?: {
    pipeline?: string;
    fieldTemplate?: string;
    emailTemplate?: string;
    agent?: string;
  };
  /** Where every pipeline of the model goes; without one, the default
   *  group. */
  groupId?: string;
  /** Links the model of custom fields by itself to every new contact, or
   *  deal, of the account. Only when the model is one. */
  autoLink?: boolean;
  /** What the agent hears of; without it, what the model says. Only when the
   *  model is one: in a kit, it follows the pipelines of the kit. */
  reach?: AgentReachDTO;
}

export interface MarketplaceApplicationDTO {
  id: string;
  modelKey: string;
  appliedAt: string;
  /** Each piece with the record it is in the account. */
  parts: (MarketplacePartDTO & { id: string })[];
}
