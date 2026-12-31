import {
  TRASH_RENAME_LIMIT,
  type TrashItemDTO,
  type TrashRefDTO,
} from "@kacto/shared-types";

export function trashRef({ entity, id, generation, version }: TrashRefDTO) {
  return { entity, id, generation, version };
}

export function trashKey(item: TrashRefDTO) {
  return [item.entity, item.id, item.generation, item.version].join(":");
}

export function canSelect(item: TrashItemDTO) {
  return item.entity !== "member" && !item.conflict;
}

export function canRestore(item: TrashItemDTO) {
  return (
    canSelect(item) ||
    (item.conflict === "duplicate" && !!TRASH_RENAME_LIMIT[item.entity])
  );
}
