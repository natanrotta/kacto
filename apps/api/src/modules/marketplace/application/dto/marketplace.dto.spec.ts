import { randomUUID } from "node:crypto";
import { ApplyMarketplaceModelDTOSchema } from "./marketplace.dto";

describe("ApplyMarketplaceModelDTOSchema", () => {
  const requestId = randomUUID();

  it("takes the intent alone, or with the choices of the preview", () => {
    for (const body of [
      { requestId },
      { requestId, skip: ["tag:frio"] },
      { requestId, names: { pipeline: "Venda 2" }, groupId: randomUUID() },
      { requestId, names: { fieldTemplate: "Endereço" }, autoLink: true },
      { requestId, names: { emailTemplate: "Primeiro contato" } },
      {
        requestId,
        names: { agent: "Recepção SP" },
        reach: {
          unassigned: true,
          pipelineIds: [randomUUID()],
          deviceIds: [randomUUID()],
        },
      },
    ])
      expect(ApplyMarketplaceModelDTOSchema.parse(body)).toEqual(body);
  });

  it.each([
    [{}],
    [{ requestId: "short" }],
    [{ requestId: "x".repeat(101) }],
    [{ requestId, skip: "tag:frio" }],
    [{ requestId, accountId: "another" }],
    [{ requestId, names: { pipeline: " " } }],
    [{ requestId, names: { pipeline: "x".repeat(61) } }],
    [{ requestId, names: { tag: "Frio" } }],
    [{ requestId, names: { fieldTemplate: "x".repeat(81) } }],
    [{ requestId, names: { emailTemplate: "x".repeat(121) } }],
    [{ requestId, names: { agent: "x".repeat(61) } }],
    [{ requestId, reach: { unassigned: true } }],
    [
      {
        requestId,
        reach: { unassigned: true, pipelineIds: ["all"], deviceIds: [] },
      },
    ],
    [{ requestId, autoLink: "yes" }],
    [{ requestId, groupId: "sales" }],
  ])("refuses %j", (body) => {
    expect(ApplyMarketplaceModelDTOSchema.safeParse(body).success).toBe(false);
  });
});
