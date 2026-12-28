import { MarketplaceApplication } from "./marketplace-application.entity";

describe("MarketplaceApplication", () => {
  it("answers with the date in ISO and each piece with its record", () => {
    const parts = [
      {
        key: "tag:quente",
        type: "tag" as const,
        id: "t-1",
        label: "Quente",
        color: "red" as const,
        isNew: true,
      },
    ];
    const application = new MarketplaceApplication({
      id: "a-1",
      modelKey: "tags-temperatura",
      createdAt: new Date("2026-12-27T12:00:00Z"),
      parts,
    });
    expect(application.modelKey).toBe("tags-temperatura");
    expect(application.toJSON()).toEqual({
      id: "a-1",
      modelKey: "tags-temperatura",
      appliedAt: "2026-12-27T12:00:00.000Z",
      parts,
    });
  });
});
