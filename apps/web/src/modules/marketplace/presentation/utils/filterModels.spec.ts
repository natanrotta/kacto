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
const models = [heat, clinic];

describe("filterModels", () => {
  it.each([
    ["", "all", models],
    ["clinica", "all", [clinic]],
    ["CONSULTA", "all", [clinic]],
    ["convenio", "all", [clinic]],
    ["", "sales", [heat]],
    ["clinica", "sales", []],
  ] as const)("search %j in %s", (search, area, expected) => {
    expect(filterModels(models, search, area)).toEqual(expected);
  });
});
