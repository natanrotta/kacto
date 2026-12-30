import type { PlatformFeature } from "./features.js";

export const TRASH_ENTITIES = [
  "contact",
  "deal",
  "chat",
  "pipeline",
  "pipeline_stage",
  "pipeline_group",
] as const;
export type TrashEntity = (typeof TRASH_ENTITIES)[number];
export const TRASH_FEATURE: Record<TrashEntity, PlatformFeature> = {
  contact: "CONTACTS",
  deal: "PIPELINE",
  chat: "INBOX",
  pipeline: "PIPELINE",
  pipeline_stage: "PIPELINE",
  pipeline_group: "PIPELINE",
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
