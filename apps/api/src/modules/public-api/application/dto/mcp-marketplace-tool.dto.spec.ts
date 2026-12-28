import {
  APPLICABLE_KINDS,
  MarketplaceModelsApplyArgsSchema,
  MarketplaceModelsGetArgsSchema,
  MarketplaceModelsListArgsSchema,
} from "./mcp-marketplace-tool.dto";

const ok =
  (schema: { safeParse(value: unknown): { success: boolean } }) =>
  (value: unknown): boolean =>
    schema.safeParse(value).success;

describe("mcp-marketplace-tool.dto", () => {
  it("marketplace_models_list takes any filter, and never the kind of agents", () => {
    expect(APPLICABLE_KINDS).toEqual([
      "kits",
      "pipeline",
      "customFields",
      "lostReasons",
      "tags",
      "emails",
    ]);
    expect(MarketplaceModelsListArgsSchema.parse({})).toEqual({ limit: 30 });
    const valid = ok(MarketplaceModelsListArgsSchema);
    expect(valid({ kind: "kits", area: "sales", search: "b2b" })).toBe(true);
    expect(valid({ kind: "agents" })).toBe(false);
    expect(valid({ limit: 0 })).toBe(false);
    expect(valid({ limit: 101 })).toBe(false);
    expect(valid({ page: 2 })).toBe(false);
  });

  it("marketplace_models_get takes only the key", () => {
    const valid = ok(MarketplaceModelsGetArgsSchema);
    expect(valid({ key: "pipeline-venda" })).toBe(true);
    expect(valid({})).toBe(false);
    expect(valid({ key: "" })).toBe(false);
    expect(valid({ key: "pipeline-venda", skip: [] })).toBe(false);
  });

  it("marketplace_models_apply takes nothing that is only of the screen", () => {
    const valid = ok(MarketplaceModelsApplyArgsSchema);
    expect(valid({ key: "tags-temperatura", skip: ["tag:morno"] })).toBe(true);
    expect(valid({ key: "pipeline-venda", name: "Vendas" })).toBe(true);
    expect(valid({ key: "pipeline-venda", name: "  " })).toBe(false);
    for (const only of [
      { requestId: "12345678" },
      { autoLink: true },
      { reach: {} },
      { userId: "u-1" },
    ])
      expect(valid({ key: "pipeline-venda", ...only })).toBe(false);
  });
});
