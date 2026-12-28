import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { kitContents } from "./kit-contents";

describe("kitContents", () => {
  const about = { area: "sales" as const, name: "x", description: "x" };
  const pipeline = (name: string): MarketplaceModel => ({
    ...about,
    key: `pipeline-${name.toLowerCase()}`,
    kind: "pipeline",
    pipelines: [{ name, stages: [{ name: "Proposta", color: "blue" }] }],
    lostReasons: ["Preço"],
    tags: [{ label: "Quente", color: "red" }],
  });
  const agent = (
    overrides: Partial<NonNullable<MarketplaceModel["agents"]>[number]>,
  ): MarketplaceModel => ({
    ...about,
    key: "agents-x",
    kind: "agents",
    agents: [
      {
        name: "Agente",
        description: "x",
        profile: "sales",
        hears: ["deal.created"],
        hearsUnassigned: true,
        needs: [],
        pairs: [],
        policy: {},
        instructions: "x",
        ...overrides,
      },
    ],
  });
  const followed = (model: MarketplaceModel) =>
    kitContents([pipeline("Inbound"), pipeline("Outbound"), model]).agents?.[0]
      ?.follows;

  it("puts the pieces together, a repeated one once", () => {
    const { pipelines, lostReasons, tags } = kitContents([
      pipeline("Inbound"),
      { ...pipeline("Outbound"), lostReasons: ["PREÇO", "Sem resposta"] },
    ]);
    expect(pipelines?.map(({ name }) => name)).toEqual(["Inbound", "Outbound"]);
    expect(lostReasons).toEqual(["Preço", "Sem resposta"]);
    expect(tags).toEqual([{ label: "Quente", color: "red" }]);
  });

  it("keeps an agent to the pipelines it goes with, or to all of the kit", () => {
    expect(followed(agent({ pairs: ["pipeline-outbound"] }))).toEqual([
      "Outbound",
    ]);
    expect(followed(agent({ pairs: ["tags-origem"] }))).toEqual([
      "Inbound",
      "Outbound",
    ]);
  });

  it("keeps to none the one that would miss something, or that is given its work", () => {
    for (const other of [
      agent({ hears: ["deal.created", "contact.created"] }),
      agent({ hears: ["deal.won", "email.clicked"] }),
      agent({ hears: ["chat.message_received"] }),
      agent({ hearsUnassigned: false }),
    ])
      expect(followed(other)).toBeUndefined();
  });
});
