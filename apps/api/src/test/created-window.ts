import type { CreatedWindow } from "@shared/util/created-page";
export function newest<T extends { id: string; createdAt: Date }>(
  rows: T[],
  { before, take }: CreatedWindow,
) {
  return rows
    .filter(
      (row) =>
        !before ||
        row.createdAt < before.at ||
        (row.createdAt.getTime() === before.at.getTime() && row.id < before.id),
    )
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() ||
        b.id.localeCompare(a.id),
    )
    .slice(0, take);
}
