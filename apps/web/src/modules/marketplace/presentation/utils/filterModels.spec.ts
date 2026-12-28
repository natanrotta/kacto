import { describe, expect, it } from "vitest";
import { makeMarketplaceModel } from "@/test/factories";
import { filterModels } from "./filterModels";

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
const models = [heat, clinic, sale];

describe("filterModels", () => {
  it.each([
    ["", "all", models],
    ["clinica", "all", [clinic]],
    ["CONSULTA", "all", [clinic]],
    ["convenio", "all", [clinic]],
    ["negociacao", "all", [sale]],
    ["preco", "all", [sale]],
    ["", "sales", [heat]],
    ["clinica", "sales", []],
  ] as const)("search %j in %s", (search, area, expected) => {
    expect(filterModels(models, search, area)).toEqual(expected);
  });
});
