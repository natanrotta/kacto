import { MAX_DEAL_TAGS } from "@kacto/shared-types";
import { ConflictError } from "@shared/error";

export function dealTagIds(ids: readonly string[]): string[] {
  const unique = new Set(ids);
  if (unique.size > MAX_DEAL_TAGS)
    throw new ConflictError("Too many deal tags");
  return [...unique];
}

export function changeDealTag(
  current: string[],
  tagId: string,
  action: "tag" | "untag",
) {
  return dealTagIds(
    action === "tag"
      ? [...current, tagId]
      : current.filter((id) => id !== tagId),
  );
}
