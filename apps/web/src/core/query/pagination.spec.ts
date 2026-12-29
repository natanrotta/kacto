import { describe, it, expect } from "vitest";
import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { nextPage } from "./pagination";

describe("pagination", () => {
  it.each([0, 1, 19, 20, 21, 40, 41])(
    "reads %i items exactly once",
    (total) => {
      const all = Array.from({ length: total }, (_, id) => id);
      const result: number[] = [];
      const seen: number[] = [];
      let offset: number | undefined = 0;
      expect(INFINITE_PAGE_SIZE).toBe(20);
      do {
        seen.push(offset);
        const items = all.slice(offset, offset + INFINITE_PAGE_SIZE);
        result.push(...items);
        offset = nextPage<number>(
          { items, nextCursor: result.length < total ? result.length : null },
          seen,
        );
      } while (offset !== undefined);
      expect(result).toEqual(all);
      expect(seen.length).toBe(Math.max(1, Math.ceil(total / 20)));
    },
  );
  it("stops on empty, repeated or broken directional cursors", () => {
    expect(nextPage({ items: [], nextCursor: 20 }, [0])).toBeUndefined();
    expect(
      nextPage({ items: [1], nextCursor: { member: "1" } }, [{ member: "1" }]),
    ).toBeUndefined();
    expect(nextPage({ items: [1], nextCursor: "" }, [null])).toBeUndefined();
    expect(
      nextPage({ items: [1], nextCursor: "A" }, [null, "A", "B"]),
    ).toBeUndefined();
  });
});
