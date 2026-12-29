/** Restore cursor order after a batched lookup. Missing IDs were deleted. */
export const inOrderOf = <T extends { id: string }>(
  ids: string[],
  rows: T[],
): T[] => {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
};
