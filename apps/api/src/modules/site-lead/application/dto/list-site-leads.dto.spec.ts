import { ListSiteLeadsSchema } from "./list-site-leads.dto";

describe("ListSiteLeadsSchema", () => {
  it("defaults to the first page of twenty", () => {
    expect(ListSiteLeadsSchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it("trims the search and treats a blank one as none", () => {
    expect(ListSiteLeadsSchema.parse({ search: "  ana  " }).search).toBe("ana");
    expect(ListSiteLeadsSchema.parse({ search: "   " }).search).toBeUndefined();
  });

  it("refuses an oversized page, a long or binary search and extra fields", () => {
    for (const body of [
      { limit: 101 },
      { page: 0 },
      { search: "a".repeat(201) },
      { search: "a\0b" },
      { accountId: "x" },
    ])
      expect(ListSiteLeadsSchema.safeParse(body).success).toBe(false);
  });
});
