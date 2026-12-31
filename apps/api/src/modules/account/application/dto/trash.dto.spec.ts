import type { z } from "zod";
import {
  PICKER_SEARCH_MAX_LENGTH,
  type TrashListDTO,
} from "@kacto/shared-types";
import { TrashListSchema } from "./trash.dto";

describe("TrashListSchema", () => {
  it("keeps unfiltered requests compatible and normalizes search", () => {
    expectTypeOf<
      z.input<typeof TrashListSchema>
    >().toEqualTypeOf<TrashListDTO>();
    const input = { entity: "contact" };
    expect(TrashListSchema.parse(input)).toEqual(input);
    expect(
      TrashListSchema.parse({
        ...input,
        search: "  Ana  ",
        from: "2026-02-01T00:00:00-03:00",
        to: "2026-02-01T03:00:00Z",
      }).search,
    ).toBe("Ana");
    expect(
      TrashListSchema.parse({ ...input, search: "  " }).search,
    ).toBeUndefined();
  });

  it.each([
    { search: "a".repeat(PICKER_SEARCH_MAX_LENGTH + 1) },
    { from: "not a date" },
    { to: "2026-02-30T00:00:00Z" },
    { from: "2026-02-01T00:00:00-03:00", to: "2026-02-01T02:00:00Z" },
    { accountId: "other" },
  ])("rejects invalid filters %j", (input) => {
    expect(
      TrashListSchema.safeParse({ entity: "contact", ...input }).success,
    ).toBe(false);
  });
});
