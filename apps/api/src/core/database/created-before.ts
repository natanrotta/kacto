import type { PagePosition } from "@shared/util/page-cursor";
export const createdBefore = (before?: PagePosition) =>
  before
    ? {
        OR: [
          { created_at: { lt: before.at } },
          { created_at: before.at, id: { lt: before.id } },
        ],
      }
    : {};
