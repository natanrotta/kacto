import { SiteLeadDTOSchema } from "./site-lead.dto";

const lead = {
  name: " Lia Gomes ",
  email: " LIA@example.org ",
  phone: "(11) 98888-1234",
  source: "hero",
};

describe("SiteLeadDTOSchema", () => {
  it("normalizes the contact and accepts known campaign fields", () => {
    expect(
      SiteLeadDTOSchema.parse({ ...lead, utm: { campaign: " vendas " } }),
    ).toEqual({
      name: "Lia Gomes",
      email: "lia@example.org",
      phone: "+5511988881234",
      source: "hero",
      utm: { campaign: "vendas" },
    });
  });
  it("accepts international numbers", () => {
    expect(
      SiteLeadDTOSchema.parse({ ...lead, phone: "+1 202 555 0117" }).phone,
    ).toBe("+12025550117");
  });
  it.each([
    { name: "  " },
    { name: "a".repeat(101) },
    { name: "a\u0000b" },
    { email: "a@" },
    { phone: "123" },
    { phone: "ligar 11988881234" },
    { phone: "+5511988881234 ext 1" },
    { source: "other" },
    { accountId: "1" },
    { utm: { url: "bad" } },
    { utm: { campaign: "x".repeat(151) } },
  ])("rejects %j", (overrides) => {
    expect(SiteLeadDTOSchema.safeParse({ ...lead, ...overrides }).success).toBe(
      false,
    );
  });
});
