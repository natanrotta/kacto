import { seatOf } from "@modules/marketplace/test/seat";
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
    pipelines: [
      { name: "Venda", stages: [{ name: "Proposta", color: "blue" }] },
    ],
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
    agents: [
      {
        name: "Vendedor",
        description: "Conduz a venda.",
        profile: "sales",
        hears: ["deal.created"],
        hearsUnassigned: true,
        needs: ["PIPELINE"],
        pairs: ["pipeline-venda"],
        policy: { delete_contacts: "blocked" },
        instructions: "Você vende.",
      },
    ],
  };

  it("has every piece of the model", () => {
    expect(contentsOf(model)).toEqual({
      kind: "pipeline",
      pipelines: model.pipelines,
      fieldTemplates: model.fieldTemplates,
      lostReasons: model.lostReasons,
      tags: model.tags,
      emails: model.emails,
      agents: model.agents,
    });
  });

  it("leaves out the skipped ones, and is empty with all of them", () => {
    const some = contentsOf(model, ["pipeline:venda", "reason:preço"]);
    expect(some).toMatchObject({
      pipelines: [],
      lostReasons: ["Sem resposta"],
    });
    expect(isEmpty(some)).toBe(false);
    const none = [
      "pipeline:venda",
      "fields:reunião",
      "reason:preço",
      "reason:sem resposta",
      "tag:quente",
      "email:retomada",
      "agent:vendedor",
    ];
    expect(isEmpty(contentsOf(model, none))).toBe(true);
  });

  it("keeps only what the seat can create on the screens", () => {
    const all = contentsOf(model);
    expect(creatableBy(seatOf(["PIPELINE"]), all)).toEqual({
      ...all,
      tags: [],
      emails: [],
      agents: [],
    });
    expect(creatableBy(seatOf(["CONTACTS", "TAGS"]), all)).toEqual({
      ...all,
      pipelines: [],
      lostReasons: [],
      emails: [],
      agents: [],
    });
    expect(creatableBy(seatOf(["EMAIL_MARKETING"]), all)).toMatchObject({
      pipelines: [],
      fieldTemplates: [],
      tags: [],
      emails: model.emails,
    });
    expect(isEmpty(creatableBy(seatOf(["INBOX"]), all))).toBe(true);
  });

  it("keeps the agents only for an ADMIN, as their screen does", () => {
    const all = contentsOf(model);
    const { agents } = creatableBy(seatOf(["AI_ACTIONS"], "ADMIN"), all);
    expect(agents).toEqual(model.agents);
    expect(isEmpty(creatableBy(seatOf(["AI_ACTIONS"]), all))).toBe(true);
  });

  it("is described without the bodies of its e-mails and how its agents work", () => {
    const { emails: _emails, agents: _agents, ...rest } = model;
    expect(describeModel(model)).toEqual({
      ...rest,
      emails: [
        { name: "Retomada", subject: "Ainda faz sentido?", format: "TEXT" },
      ],
      agents: [
        {
          name: "Vendedor",
          description: "Conduz a venda.",
          profile: "sales",
          hears: ["deal.created"],
          hearsUnassigned: true,
          needs: ["PIPELINE"],
          pairs: ["pipeline-venda"],
        },
      ],
    });
    expect(describeModel(rest)).toEqual(rest);
  });

  it("tells the pieces the seat cannot create as the catalog has them", () => {
    const seat = seatOf(["PIPELINE", "TAGS"]);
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
      {
        key: "agent:vendedor",
        type: "agent",
        label: "Vendedor",
        description: "Conduz a venda.",
        profile: "sales",
        hears: ["deal.created"],
        hearsUnassigned: true,
        needs: ["PIPELINE"],
        pairs: ["pipeline-venda"],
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
