import type { PlatformFeature } from "./features.js";

export const TRASH_ENTITIES = [
  "contact",
  "deal",
  "chat",
  "chat_note",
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
export const TRASH_FEATURE: Record<TrashEntity, PlatformFeature> = {
  contact: "CONTACTS",
  deal: "PIPELINE",
  chat: "INBOX",
  chat_note: "INBOX",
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
  return (
    entity === "knowledge" ||
    keys.includes(TRASH_FEATURE[entity]) ||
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
}
export interface TrashRestoreDTO {
  target: TrashRefDTO;
  dependents: TrashRefDTO[];
  name?: string;
}
