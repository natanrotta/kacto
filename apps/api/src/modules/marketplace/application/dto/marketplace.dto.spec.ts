import { randomUUID } from "node:crypto";
import { ApplyMarketplaceModelDTOSchema } from "./marketplace.dto";

describe("ApplyMarketplaceModelDTOSchema", () => {
  const requestId = randomUUID();

  it("takes the intent alone, or with the pieces left out", () => {
    for (const body of [{ requestId }, { requestId, skip: ["tag:frio"] }])
      expect(ApplyMarketplaceModelDTOSchema.parse(body)).toEqual(body);
  });

  it.each([
    [{}],
    [{ requestId: "short" }],
    [{ requestId: "x".repeat(101) }],
    [{ requestId, skip: "tag:frio" }],
    [{ requestId, accountId: "another" }],
  ])("refuses %j", (body) => {
    expect(ApplyMarketplaceModelDTOSchema.safeParse(body).success).toBe(false);
  });
});
