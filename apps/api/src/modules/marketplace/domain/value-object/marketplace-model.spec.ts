import {
  contentsOf,
  isEmpty,
  type MarketplaceModel,
} from "./marketplace-model";

describe("contentsOf", () => {
  const model: MarketplaceModel = {
    key: "pipeline-venda",
    kind: "pipeline",
    area: "sales",
    name: "Venda",
    description: "Venda simples.",
    stages: [{ name: "Proposta", color: "blue" }],
    lostReasons: ["Preço", "Sem resposta"],
    tags: [{ label: "Quente", color: "red" }],
  };

  it("has every piece of the model", () => {
    expect(contentsOf(model)).toEqual({
      pipeline: { name: "Venda", stages: model.stages },
      lostReasons: model.lostReasons,
      tags: model.tags,
    });
  });

  it("leaves out the skipped ones, and is empty with all of them", () => {
    const some = contentsOf(model, ["pipeline", "reason:preço"]);
    expect(some).toMatchObject({
      pipeline: null,
      lostReasons: ["Sem resposta"],
    });
    expect(isEmpty(some)).toBe(false);
    const none = [
      "pipeline",
      "reason:preço",
      "reason:sem resposta",
      "tag:quente",
    ];
    expect(isEmpty(contentsOf(model, none))).toBe(true);
  });

  it("has nothing the model does not have", () => {
    const { key, kind, area, name, description } = model;
    expect(isEmpty(contentsOf({ key, kind, area, name, description }))).toBe(
      true,
    );
  });
});
