import { describe, expect, it } from "vitest";
import { makeMarketplaceModel } from "@/test/factories";
import { filterModels, NO_FILTERS } from "./filterModels";

const heat = makeMarketplaceModel();
const clinic = makeMarketplaceModel({
  key: "tags-clinica",
  area: "segment",
  name: "Clínica",
  description: "Primeira consulta e retorno.",
  tags: [{ label: "Convênio", color: "blue" }],
});
const sale = makeMarketplaceModel({
  key: "pipeline-venda",
  kind: "pipeline",
  area: "service",
  name: "Venda",
  tags: undefined,
  stages: [{ name: "Negociação", color: "blue" }],
  lostReasons: ["Preço alto"],
});
const template = {
  name: "Reunião",
  description: "",
  record: "deal" as const,
  fields: [{ label: "Participantes", type: "TEXT" as const }],
};
const meeting = makeMarketplaceModel({
  key: "customFields-reuniao",
  kind: "customFields",
  area: "postSale",
  name: "Encontro",
  tags: undefined,
  fieldTemplates: [template],
});
const kit = { ...sale, key: "pipeline-kit", fieldTemplates: [template] };
const first = makeMarketplaceModel({
  key: "emails-primeiro-contato",
  kind: "emails",
  area: "marketing",
  name: "Primeiro contato",
  tags: undefined,
  intent: "capture",
  emails: [
    {
      name: "Primeiro contato",
      subject: 'Dúvida, {{contato.primeiro_nome | "amigo"}}',
      format: "TEXT",
    },
  ],
});
const newsletter = makeMarketplaceModel({
  key: "emails-newsletter",
  kind: "emails",
  area: "marketing",
  name: "Newsletter",
  tags: undefined,
  intent: "attract",
  emails: [{ name: "Newsletter", subject: "Novidades", format: "HTML" }],
});
const series = makeMarketplaceModel({
  key: "emails-serie-fria",
  kind: "emails",
  area: "marketing",
  name: "Fria",
  tags: undefined,
  intent: "capture",
  emails: [
    { name: "Fria · 1. Oi", subject: "Oi", format: "TEXT", day: 0 },
    { name: "Fria · 2. Retorno", subject: "E aí?", format: "HTML", day: 3 },
  ],
});
const others = [heat, clinic, sale, meeting, kit];
const models = [...others, first, newsletter, series];

describe("filterModels", () => {
  it.each([
    ["", "all", models],
    ["clinica", "all", [clinic]],
    ["CONSULTA", "all", [clinic]],
    ["convenio", "all", [clinic]],
    ["negociacao", "all", [sale, kit]],
    ["preco", "all", [sale, kit]],
    ["participantes", "all", [meeting]],
    ["reuniao", "all", [kit]],
    ["duvida", "all", [first]],
    ["amigo", "all", [first]],
    ["primeiro_nome", "all", []],
    ["retorno", "all", [clinic, series]],
    ["", "sales", [heat]],
    ["clinica", "sales", []],
  ] as const)("search %j in %s", (search, area, expected) => {
    expect(filterModels(models, { ...NO_FILTERS, search, area })).toEqual(
      expected,
    );
  });

  it.each([
    [{ shape: "TEXT" }, [first]],
    [{ shape: "HTML" }, [newsletter]],
    [{ shape: "series" }, [series]],
    [{ intent: "capture" }, [first, series]],
    [{ intent: "capture", shape: "series" }, [series]],
    [{ intent: "sell" }, []],
  ] as const)("%j is only of the e-mails", (filter, expected) => {
    expect(filterModels(models, { ...NO_FILTERS, ...filter })).toEqual([
      ...others,
      ...expected,
    ]);
  });
});
