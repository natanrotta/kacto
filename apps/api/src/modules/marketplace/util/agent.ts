import {
  type AgentEventType,
  type AgentPolicy,
  type AiActionKind,
  AI_ACTION_KIND_KEYS,
  type MarketplaceAgentProfile,
  type MarketplaceArea,
  PLATFORM_FEATURES,
  type PlatformFeature,
  readableEventTypes,
} from "@kacto/shared-types";
import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";

/** An agent of the catalog, as it is written. */
export interface ReadyAgent {
  key: `agents-${string}`;
  area: MarketplaceArea;
  name: string;
  description: string;
  profile: MarketplaceAgentProfile;
  /** Besides what became of what it asked for, which every agent hears. */
  hears: AgentEventType[];
  /** It works on what somebody gives it. Without this it also hears what is
   *  with nobody, every chat included: only for who is the first to attend. */
  isGiven?: true;
  isTimed?: true;
  /** Besides the modules of its profile and of what it hears. */
  needs?: PlatformFeature[];
  /** The keys of the models it goes with. */
  pairs: string[];
  /** The text it works by: who it is, what for, the steps, what it never does
   *  and when it calls a person. */
  role: string;
  goal: string;
  steps: string[];
  limits: string[];
  person: string[];
}

/** The MCP only lets an agent write in a chat with every channel on. */
const CHATS: PlatformFeature[] = [
  "INBOX",
  "WHATSAPP_QR",
  "WHATSAPP_OFFICIAL",
  "INSTAGRAM",
  "CONTACTS",
];
const NEEDS: Record<MarketplaceAgentProfile, PlatformFeature[]> = {
  sales: [...CHATS, "PIPELINE"],
  service: CHATS,
  email: ["EMAIL_MARKETING"],
  records: ["CONTACTS"],
  readOnly: [],
};

/** What reaches who is in the chat, or takes the chat out of the queue. */
const TALKS: AiActionKind[] = [
  "send_message",
  "react",
  "mark_read",
  "dismiss_waiting",
  "schedule_message",
  "send_wa_template",
  "delete_message",
  "start_chat",
  "send_group_message",
  "instagram_reply",
];
const CAMPAIGNS: AiActionKind[] = [
  "create_campaign",
  "send_campaign",
  "pause_campaign",
  "cancel_campaign",
  "send_test",
  "create_template",
  "delete_template",
];
/** What changes the account itself, or many records at once. */
const STRUCTURE: AiActionKind[] = [
  "import_contacts",
  "delete_contacts",
  "import_deals",
  "remove_deal",
  "edit_stages",
  "create_pipe",
  "apply_model",
  "disconnect_device",
  "webhooks",
];
const TALKER: AiActionKind[] = [
  "send_group_message",
  ...CAMPAIGNS,
  ...STRUCTURE,
];

/** Where each profile is not like a new agent: what it asks for and what it
 *  never does. */
const RULES: Record<
  MarketplaceAgentProfile,
  { asks?: AiActionKind[]; never: readonly AiActionKind[] }
> = {
  sales: { asks: ["win_deal", "reopen_deal"], never: TALKER },
  service: { never: TALKER },
  email: {
    // To resume one is to send again.
    asks: ["create_campaign", "pause_campaign"],
    never: [
      ...TALKS,
      ...STRUCTURE,
      "move_deal",
      "win_deal",
      "lose_deal",
      "reopen_deal",
    ],
  },
  records: {
    asks: ["create_contact", "edit_deal"],
    never: [
      ...TALKS,
      ...CAMPAIGNS,
      "delete_contacts",
      "win_deal",
      "lose_deal",
      "remove_deal",
      "disconnect_device",
      "webhooks",
    ],
  },
  readOnly: { never: AI_ACTION_KIND_KEYS },
};

const policyOf = (profile: MarketplaceAgentProfile): Partial<AgentPolicy> => {
  const { asks = [], never } = RULES[profile];
  return Object.fromEntries([
    ...asks.map((kind) => [kind, "approval"]),
    ...never.map((kind) => [kind, "blocked"]),
  ]);
};

/** The modules without which the account does not have the event. */
const modulesOf = (type: AgentEventType): PlatformFeature[] =>
  PLATFORM_FEATURES.filter(
    (feature) =>
      !readableEventTypes(
        PLATFORM_FEATURES.filter((each) => each !== feature),
      ).includes(type),
  );

const listed = (items: string[], mark: (index: number) => string): string =>
  items.map((item, index) => `${mark(index)} ${item}`).join("\n");

const instructionsOf = ({
  role,
  goal,
  steps,
  limits,
  person,
}: ReadyAgent): string =>
  [
    role,
    `Objetivo\n${goal}`,
    `Como trabalhar\n${listed(steps, (index) => `${index + 1}.`)}`,
    `O que não fazer\n${listed(limits, () => "-")}`,
    `Chame uma pessoa quando\n${listed(person, () => "-")}`,
  ].join("\n\n");

/** "[seus dias e horários]": what the account fills in. */
const BLANK = /\[[^\]]+\]/;

export function toAgentModel(ready: ReadyAgent): MarketplaceModel {
  const { key, area, name, description, profile, hears, pairs } = ready;
  const needs = new Set<PlatformFeature>([
    // It connects by the MCP.
    "MCP",
    ...NEEDS[profile],
    ...(ready.needs ?? []),
    ...hears.flatMap(modulesOf),
  ]);
  const instructions = instructionsOf(ready);
  return {
    key,
    kind: "agents",
    area,
    name,
    description,
    agents: [
      {
        name,
        description,
        profile,
        hears,
        hearsUnassigned: !ready.isGiven,
        ...(ready.isTimed && { isTimed: true }),
        ...(BLANK.test(instructions) && { hasBlanks: true }),
        needs: PLATFORM_FEATURES.filter((feature) => needs.has(feature)),
        pairs,
        policy: policyOf(profile),
        instructions,
      },
    ],
  };
}
