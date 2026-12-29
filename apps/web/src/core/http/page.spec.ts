import { describe, it, expect } from "vitest";
import { cursorPage, numberedPage } from "./page";
describe("dashboard page compatibility", () => {
  it("maps both wire formats into the same live cache", () => {
    const read = cursorPage<{ chats: string[]; nextCursor: string | null }>(
      "chats",
    );
    const expected = { chats: ["a"], nextCursor: "b" };
    expect(read(expected)).toBe(expected);
    expect(
      read({
        items: ["a"],
        meta: { mode: "cursor", limit: 20, nextCursor: "b" },
      }),
    ).toEqual(expected);
  });
  it("retains counts when reading numbered pages", () => {
    const meta = {
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      mode: "page" as const,
    };
    expect(numberedPage({ items: ["a"], meta })).toEqual({ data: ["a"], meta });
  });
});
