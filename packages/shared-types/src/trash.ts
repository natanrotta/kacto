import type { PlatformFeature } from "./features.js";

export const TRASH_ENTITIES = [
  "contact",
  "deal",
  "chat",
  "chat_note",
  "local_message",
  "member",
  "scheduled_message",
  "account_webhook",
  "pipeline",
  "pipeline_stage",
  "pipeline_group",
  "tag",
  "template",
  "field",
  "email_template",
  "agent",
  "quick_text",
  "sector",
  "campaign",
  "knowledge",
  "device",
] as const;
export type TrashEntity = (typeof TRASH_ENTITIES)[number];
export const TRASH_FEATURE: Record<TrashEntity, PlatformFeature | null> = {
  contact: "CONTACTS",
  deal: "PIPELINE",
  chat: "INBOX",
  chat_note: "INBOX",
  local_message: "INBOX",
  member: null,
  scheduled_message: "SCHEDULED_MESSAGES",
  account_webhook: "DEVICE_WEBHOOKS",
  pipeline: "PIPELINE",
  pipeline_stage: "PIPELINE",
  device: "DEVICES",
  knowledge: "AI_ACTIONS",
  campaign: "EMAIL_MARKETING",
  sector: "INBOX",
  quick_text: "INBOX",
  agent: "AI_ACTIONS",
  email_template: "EMAIL_MARKETING",
  field: "CONTACTS",
  template: "CONTACTS",
  tag: "TAGS",
  pipeline_group: "PIPELINE",
};
export function canViewTrash(
  keys: readonly PlatformFeature[],
  entity: TrashEntity,
) {
  const feature = TRASH_FEATURE[entity];
  return (
    feature === null ||
    entity === "knowledge" ||
    keys.includes(feature) ||
    ((entity === "field" || entity === "template") && keys.includes("PIPELINE"))
  );
}
export const TRASH_RENAME_LIMIT: Partial<Record<TrashEntity, number>> = {
  pipeline: 64,
  pipeline_group: 64,
  pipeline_stage: 30,
  tag: 40,
  template: 80,
  field: 120,
};
export interface TrashRefDTO {
  entity: TrashEntity;
  id: string;
  generation: string;
  version: string;
}
export interface TrashItemDTO extends TrashRefDTO {
  label: string;
  deletedAt: string;
  expiresAt: string;
  conflict: "destination" | "duplicate" | null;
}
export interface TrashPageDTO {
  items: TrashItemDTO[];
  next: string | null;
}
export interface TrashListDTO {
  entity: TrashEntity;
  cursor?: string;
  search?: string;
  /** Inclusive deletion instants in ISO 8601, in the user's local day range. */
  from?: string;
  to?: string;
}
export interface TrashRestoreDTO {
  target: TrashRefDTO;
  dependents: TrashRefDTO[];
  name?: string;
}
