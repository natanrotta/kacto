import {
  blockedFor,
  contentsOf,
  creatableBy,
  describeModel,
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
    fieldTemplates: [
      {
        name: "Reunião",
        description: "Quando foi.",
        record: "deal",
        fields: [{ label: "Data", type: "DATE" }],
      },
    ],
    lostReasons: ["Preço", "Sem resposta"],
    tags: [{ label: "Quente", color: "red" }],
    emails: [
      {
        name: "Retomada",
        subject: "Ainda faz sentido?",
        format: "TEXT",
        html: null,
        text: "Oi.",
      },
    ],
  };

  it("has every piece of the model", () => {
    expect(contentsOf(model)).toEqual({
      kind: "pipeline",
      pipeline: { name: "Venda", stages: model.stages },
      fieldTemplates: model.fieldTemplates,
      lostReasons: model.lostReasons,
      tags: model.tags,
      emails: model.emails,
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
      "fields:reunião",
      "reason:preço",
      "reason:sem resposta",
      "tag:quente",
      "email:retomada",
    ];
    expect(isEmpty(contentsOf(model, none))).toBe(true);
  });

  it("keeps only what the seat can create on the screens", () => {
    const all = contentsOf(model);
    expect(creatableBy({ features: ["PIPELINE"] }, all)).toEqual({
      ...all,
      tags: [],
      emails: [],
    });
    expect(creatableBy({ features: ["CONTACTS", "TAGS"] }, all)).toEqual({
      ...all,
      pipeline: null,
      lostReasons: [],
      emails: [],
    });
    expect(creatableBy({ features: ["EMAIL_MARKETING"] }, all)).toMatchObject({
      pipeline: null,
      fieldTemplates: [],
      tags: [],
      emails: model.emails,
    });
    expect(isEmpty(creatableBy({ features: ["INBOX"] }, all))).toBe(true);
  });

  it("is described without the bodies of its e-mails", () => {
    const { emails: _emails, ...rest } = model;
    expect(describeModel(model)).toEqual({
      ...rest,
      emails: [
        { name: "Retomada", subject: "Ainda faz sentido?", format: "TEXT" },
      ],
    });
    expect(describeModel(rest)).toEqual(rest);
  });

  it("tells the pieces the seat cannot create as the catalog has them", () => {
    const seat = { features: ["PIPELINE" as const, "TAGS" as const] };
    expect(blockedFor(seat, contentsOf(model))).toEqual([
      {
        key: "email:retomada",
        type: "email",
        label: "Retomada",
        subject: "Ainda faz sentido?",
        format: "TEXT",
        isNew: true,
        isBlocked: true,
      },
    ]);
  });

  it("has nothing the model does not have", () => {
    const { key, kind, area, name, description } = model;
    expect(isEmpty(contentsOf({ key, kind, area, name, description }))).toBe(
      true,
    );
  });
});
