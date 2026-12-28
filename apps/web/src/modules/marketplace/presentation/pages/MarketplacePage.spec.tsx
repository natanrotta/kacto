import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppError } from "@/core/errors/AppError";
import { FeatureContext } from "@/core/access/FeatureContext";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { makeMarketplaceModel } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const marketplace = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  apply: vi.fn(),
}));
vi.mock("@/core/di/repositories", () => ({ repositories: { marketplace } }));

const { MarketplacePage } = await import("./MarketplacePage");

const heat = makeMarketplaceModel();
const clinic = makeMarketplaceModel({
  key: "tags-clinica",
  area: "segment",
  name: "Clínica",
  tags: [{ label: "Convênio", color: "blue" }],
  lastApplied: { at: "2026-12-20T12:00:00Z", by: "Ana" },
});
const parts: MarketplacePart[] = [
  {
    key: "tag:quente",
    type: "tag",
    label: "quente",
    color: "gray",
    isNew: false,
  },
  { key: "tag:frio", type: "tag", label: "Frio", color: "blue", isNew: true },
];
const openHeat = async () => {
  await userEvent.click(
    await screen.findByRole("button", { name: "Abrir Temperatura" }),
  );
  const dialog = within(await screen.findByRole("dialog"));
  await dialog.findByText("Já existe");
  return dialog;
};

beforeEach(() => {
  vi.resetAllMocks();
  marketplace.list.mockResolvedValue({ models: [heat, clinic] });
  marketplace.get.mockResolvedValue({ model: heat, parts });
  marketplace.apply.mockResolvedValue({
    id: "ap-1",
    modelKey: heat.key,
    appliedAt: "2026-12-27T12:00:00Z",
    parts: parts.map((part) => ({ ...part, id: part.key })),
  });
});

describe("MarketplacePage", () => {
  it("lists the models with what is inside and when each was applied", async () => {
    renderWithProviders(<MarketplacePage />);
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
    expect(screen.getByText("Convênio")).toBeInTheDocument();
    expect(
      screen.getByText("Aplicado em 20/12/2026 por Ana"),
    ).toBeInTheDocument();
  });

  it("finds a model by a tag inside it, and clears a search with no result", async () => {
    renderWithProviders(<MarketplacePage />);
    await screen.findByText("Temperatura");
    const search = screen.getByRole("textbox", { name: "Buscar modelo" });
    await userEvent.type(search, "convenio");
    expect(screen.queryByText("Temperatura")).toBeNull();
    expect(screen.getByText("Clínica")).toBeInTheDocument();
    await userEvent.type(search, "xyz");
    await userEvent.click(
      screen.getByRole("button", { name: "Limpar filtros" }),
    );
    expect(screen.getByText("Temperatura")).toBeInTheDocument();
  });

  it("says what is new and what the account has, and applies what is ticked", async () => {
    renderWithProviders(<MarketplacePage />);
    const dialog = await openHeat();
    expect(dialog.getByText("Nova")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("checkbox", { name: "quente" }));
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    await waitFor(() =>
      expect(marketplace.apply).toHaveBeenCalledWith(heat.key, {
        requestId: expect.any(String),
        skip: ["tag:quente"],
      }),
    );
    expect(await dialog.findByText("Criada")).toBeInTheDocument();
    expect(
      dialog.getByRole("button", { name: "Ver etiquetas" }),
    ).toBeInTheDocument();
    // The cards say it was applied now.
    await waitFor(() => expect(marketplace.list).toHaveBeenCalledTimes(2));
  });

  it("does not apply with nothing ticked", async () => {
    renderWithProviders(<MarketplacePage />);
    const dialog = await openHeat();
    await userEvent.click(dialog.getByRole("checkbox", { name: "quente" }));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Frio" }));
    expect(dialog.getByRole("button", { name: "Aplicar" })).toBeDisabled();
  });

  it("tries again with the same request after a failure", async () => {
    marketplace.apply.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />);
    const dialog = await openHeat();
    const button = dialog.getByRole("button", { name: "Aplicar" });
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await dialog.findByText("Criada");
    const [first, second] = marketplace.apply.mock.calls;
    expect(second?.[1].requestId).toBe(first?.[1].requestId);
  });

  it("does not point to the contacts when the seat cannot open them", async () => {
    renderWithProviders(
      <FeatureContext.Provider value={["TAGS"]}>
        <MarketplacePage />
      </FeatureContext.Provider>,
    );
    const dialog = await openHeat();
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    await dialog.findByText("Criada");
    expect(dialog.queryByRole("button", { name: "Ver etiquetas" })).toBeNull();
  });

  it("opens the model of a link, and offers to try again when it fails", async () => {
    marketplace.get.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?model=tags-temperatura"],
    });
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(
      await dialog.findByRole("button", { name: "Tentar novamente" }),
    );
    expect(await dialog.findByText("Frio")).toBeInTheDocument();
  });

  it.each([
    ["does not exist", 404],
    ["is of a kind the user cannot create", 403],
  ])("says so when the model of a link %s", async (_why, status) => {
    marketplace.get.mockRejectedValue(new AppError("no", "ANY", status));
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?model=tags-nada"],
    });
    expect(await screen.findByText("Modelo não encontrado")).toBeVisible();
    expect(screen.queryByText("Tentar novamente")).toBeNull();
  });

  it("offers to try again when the catalog fails", async () => {
    marketplace.list.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar novamente" }),
    );
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
  });
});
