import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router-dom";
import { AppError } from "@/core/errors/AppError";
import { FeatureContext } from "@/core/access/FeatureContext";
import type {
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { makeMarketplaceModel, TAG_COLOR } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const marketplace = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  apply: vi.fn(),
  uninstall: vi.fn(),
}));
const pipeline = vi.hoisted(() => ({
  listGroups: vi.fn(),
  createGroup: vi.fn(),
}));
const active = vi.hoisted(() => ({ role: "ADMIN", features: ["CONTACTS"] }));
vi.mock("@/core/di/repositories", () => ({
  repositories: { marketplace, pipeline },
}));
vi.mock("@/modules/auth", () => ({
  useAuth: () => ({
    user: { name: "Bia Lima", email: "bia@example.com", active },
  }),
}));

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
const sale = makeMarketplaceModel({
  key: "pipeline-suporte",
  kind: "pipeline",
  area: "service",
  name: "Suporte",
  tags: undefined,
  pipelines: [
    { name: "Suporte", stages: [{ name: "Triagem", color: "blue" }] },
  ],
  lostReasons: ["Sem retorno"],
});
const saleParts: MarketplacePart[] = [
  {
    key: "pipeline:suporte",
    type: "pipeline",
    label: "Suporte 2",
    stages: [
      { name: "Base", color: "gray" },
      { name: "Triagem", color: "blue" },
      { name: "Concluído", color: "green" },
    ],
    isNew: true,
  },
  {
    key: "reason:sem retorno",
    type: "lostReason",
    label: "Sem retorno",
    isNew: true,
  },
];
function Location() {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
}
const TAGS = { initialEntries: ["/marketplace?tab=tags"] };
const openHeat = async () => {
  await userEvent.click(
    await screen.findByRole("button", { name: "Instalar Temperatura" }),
  );
  const dialog = within(await screen.findByRole("dialog"));
  await dialog.findByText("Já existe");
  return dialog;
};

beforeEach(() => {
  vi.resetAllMocks();
  marketplace.list.mockResolvedValue({ models: [heat, clinic, sale] });
  marketplace.get.mockResolvedValue({ model: heat, parts });
  pipeline.listGroups.mockResolvedValue([
    { id: "g-1", name: "Geral", emoji: "📁", isDefault: true, pipelines: [] },
    { id: "g-2", name: "Vendas", emoji: "💼", isDefault: false, pipelines: [] },
  ]);
  marketplace.apply.mockResolvedValue({
    id: "ap-1",
    modelKey: heat.key,
    appliedAt: "2026-12-27T12:00:00Z",
    parts: parts.map((part) => ({ ...part, id: part.key })),
  });
});

describe("MarketplacePage", () => {
  it("shows the installation and asks for confirmation before uninstalling", async () => {
    marketplace.get.mockResolvedValue({
      model: clinic,
      parts,
      lastInstallation: {
        appliedAt: clinic.lastApplied?.at,
        items: [{ type: "tag", label: "Convênio", id: "t-1", isNew: true }],
      },
    });
    renderWithProviders(<MarketplacePage />);
    await userEvent.click(
      await screen.findByRole("tab", { name: /Instalados.*1/ }),
    );
    expect(screen.queryByText("Temperatura")).toBeNull();
    expect(screen.getByText("Instalado")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Abrir Clínica" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    expect(
      await dialog.findByRole("link", { name: "Convênio" }),
    ).toHaveAttribute("href", "/contacts?manage=tags");
    expect(dialog.queryByText("Frio")).toBeNull();
    expect(
      dialog.queryByRole("button", { name: /^Instalar|Aplicar/ }),
    ).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: "Desinstalar" }));
    const confirm = within(await screen.findByRole("alertdialog"));
    expect(marketplace.uninstall).not.toHaveBeenCalled();
    marketplace.list.mockResolvedValue({ models: [sale] });
    marketplace.uninstall.mockResolvedValue(undefined);
    await userEvent.click(confirm.getByRole("button", { name: "Desinstalar" }));
    expect(await screen.findByText("Nenhum modelo instalado")).toBeVisible();
    expect(marketplace.uninstall).toHaveBeenCalledWith(clinic.key);
    expect(marketplace.apply).not.toHaveBeenCalled();
  });

  it("brings an empty library back to discovery", async () => {
    marketplace.list.mockResolvedValue({ models: [sale] });
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?view=installed"],
    });
    expect(await screen.findByText("Nenhum modelo instalado")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Explorar" }));
    expect(await screen.findByText("Suporte")).toBeInTheDocument();
  });

  it("filters the whole catalogue by category, including across modules", async () => {
    renderWithProviders(<MarketplacePage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /^Todas as categorias/ }),
    );
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Atendimento" }),
    );
    expect(screen.getByText("Suporte")).toBeInTheDocument();
    expect(screen.queryByText("Clínica")).toBeNull();
    expect(screen.queryByText("Temperatura")).toBeNull();
  });

  it("keeps the contents and application history in details", async () => {
    renderWithProviders(<MarketplacePage />, TAGS);
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
    expect(screen.queryByText("Convênio")).toBeNull();
    expect(screen.queryByText(/Aplicado em/)).toBeNull();
    expect(screen.getByText("Instalado")).toBeVisible();
  });

  it("debounces results, searches tags and resets filters immediately", async () => {
    renderWithProviders(<MarketplacePage />, TAGS);
    await screen.findByText("Temperatura");
    const search = screen.getByRole("textbox", { name: "Buscar modelo" });
    await userEvent.type(search, "convenio");
    expect(search).toHaveValue("convenio");
    expect(screen.getByText("Temperatura")).toBeVisible();
    await waitFor(() => expect(screen.queryByText("Temperatura")).toBeNull());
    expect(screen.getByText("Clínica")).toBeInTheDocument();
    await userEvent.type(search, "xyz");
    await userEvent.click(
      await screen.findByRole("button", { name: "Limpar filtros" }),
    );
    expect(screen.getByText("Temperatura")).toBeInTheDocument();
  });

  it("says what is new and what the account has, and applies what is ticked", async () => {
    renderWithProviders(<MarketplacePage />, TAGS);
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
    renderWithProviders(<MarketplacePage />, TAGS);
    const dialog = await openHeat();
    await userEvent.click(dialog.getByRole("checkbox", { name: "quente" }));
    await userEvent.click(dialog.getByRole("checkbox", { name: "Frio" }));
    expect(dialog.getByRole("button", { name: "Aplicar" })).toBeDisabled();
  });

  it("tries again with the same request after a failure", async () => {
    marketplace.apply.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />, TAGS);
    const dialog = await openHeat();
    const button = dialog.getByRole("button", { name: "Aplicar" });
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await dialog.findByText("Criada");
    const [first, second] = marketplace.apply.mock.calls;
    expect(second?.[1].requestId).toBe(first?.[1].requestId);
  });

  it("asks anew when the choice changed after a failure", async () => {
    marketplace.apply.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />, TAGS);
    const dialog = await openHeat();
    const button = dialog.getByRole("button", { name: "Aplicar" });
    await userEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    // The first may have been applied, with its answer lost on the way.
    await userEvent.click(dialog.getByRole("checkbox", { name: "Frio" }));
    await userEvent.click(button);
    await dialog.findByText("Criada");
    const [first, second] = marketplace.apply.mock.calls;
    expect(second?.[1].requestId).not.toBe(first?.[1].requestId);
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

  it("keeps the last catalog available when a refresh fails", async () => {
    const { queryClient } = renderWithProviders(<MarketplacePage />, TAGS);
    const model = await screen.findByText("Temperatura");
    marketplace.list.mockRejectedValueOnce(new Error("offline"));
    await queryClient.refetchQueries({ type: "active" });
    const retry = await screen.findByRole("button", {
      name: "Tentar novamente",
    });
    expect(model).toBeVisible();
    await userEvent.click(retry);
    await waitFor(() => expect(retry).not.toBeInTheDocument());
    expect(screen.getByText("Temperatura")).toBeVisible();
  });

  it("offers to try again when the catalog fails", async () => {
    marketplace.list.mockRejectedValueOnce(new Error("offline"));
    renderWithProviders(<MarketplacePage />, TAGS);
    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar novamente" }),
    );
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
  });

  it("has a tab for each kind the user can create, with how many match the search", async () => {
    renderWithProviders(
      <FeatureContext.Provider value={["PIPELINE"]}>
        <MarketplacePage />
      </FeatureContext.Provider>,
      { initialEntries: ["/marketplace?tab=pipeline"] },
    );
    expect(await screen.findByText("Suporte")).toBeInTheDocument();
    expect(
      within(screen.getByRole("tablist", { name: "Módulos" }))
        .getAllByRole("tab")
        .map(({ textContent }) => textContent),
    ).toEqual([
      "Todos1 modelo",
      "Kits por processo0 modelos",
      "Pipelines1 modelo",
      "Campos personalizados0 modelos",
      "Motivos de perda0 modelos",
    ]);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Buscar modelo" }),
      "convenio",
    );
    expect(
      await screen.findByText("Nenhum modelo encontrado"),
    ).toBeInTheDocument();
  });

  it("shows only the tags to who can create only tags", async () => {
    renderWithProviders(
      <FeatureContext.Provider value={["TAGS"]}>
        <MarketplacePage />
      </FeatureContext.Provider>,
    );
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
    expect(
      within(screen.getByRole("tablist", { name: "Módulos" }))
        .getAllByRole("tab")
        .map(({ textContent }) => textContent),
    ).toEqual(["Todos2 modelos", "Etiquetas2 modelos"]);
  });

  it("changes the tab without losing the search", async () => {
    renderWithProviders(<MarketplacePage />);
    await userEvent.click(
      await screen.findByRole("tab", { name: /Pipelines/ }),
    );
    await screen.findByText("Suporte");
    await userEvent.type(
      screen.getByRole("textbox", { name: "Buscar modelo" }),
      "convenio",
    );
    await userEvent.click(screen.getByRole("tab", { name: /Etiquetas/ }));
    expect(await screen.findByText("Clínica")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Temperatura")).toBeNull());
  });

  describe("a pipeline", () => {
    const openSale = async () => {
      marketplace.get.mockResolvedValue({ model: sale, parts: saleParts });
      renderWithProviders(<MarketplacePage />, {
        initialEntries: ["/marketplace?tab=pipeline"],
      });
      await userEvent.click(
        await screen.findByRole("button", { name: "Instalar Suporte" }),
      );
      const dialog = within(await screen.findByRole("dialog"));
      await dialog.findByRole("textbox", { name: "Nome da pipeline" });
      return dialog;
    };

    it("previews only the chosen items with the selected group and name before applying", async () => {
      const dialog = await openSale();
      const name = dialog.getByRole("textbox", { name: "Nome da pipeline" });
      await userEvent.clear(name);
      await userEvent.type(name, "Equipe SP");
      await userEvent.click(
        await dialog.findByRole("button", { name: "Grupo" }),
      );
      await userEvent.click(
        await dialog.findByRole("option", { name: "💼 Vendas" }),
      );
      await userEvent.click(
        dialog.getByRole("checkbox", { name: "Sem retorno" }),
      );
      await userEvent.click(dialog.getByRole("button", { name: "Ver prévia" }));
      expect(dialog.getByText("Equipe SP")).toBeVisible();
      expect(dialog.getByText(/💼 Vendas/)).toBeVisible();
      expect(dialog.getByText("1 item selecionado")).toBeVisible();
      expect(
        dialog.queryByRole("tab", { name: /Motivos de perda/ }),
      ).toBeNull();
      expect(dialog.queryByRole("button", { name: "Aplicar" })).toBeNull();
      await userEvent.click(
        dialog.getByRole("button", { name: "Voltar aos ajustes" }),
      );
      expect(dialog.getByRole("button", { name: "Grupo" })).toHaveTextContent(
        "💼 Vendas",
      );
      expect(
        dialog.getByRole("checkbox", { name: "Sem retorno" }),
      ).not.toBeChecked();
      expect(marketplace.apply).not.toHaveBeenCalled();
    });

    it("creates a group from the search, previews it and applies to its id", async () => {
      const dialog = await openSale();
      const trigger = await dialog.findByRole("button", { name: "Grupo" });
      expect(trigger).toHaveTextContent("Geral");
      await userEvent.click(trigger);
      const search = await dialog.findByRole("textbox", {
        name: "Buscar grupo",
      });
      await userEvent.type(search, "vendas");
      expect(dialog.getAllByRole("option")).toHaveLength(1);
      expect(
        dialog.queryByRole("button", { name: /Criar “vendas”/ }),
      ).toBeNull();
      await userEvent.clear(search);
      await userEvent.type(search, "Sucesso");
      const created = {
        id: "g-new",
        name: "Sucesso",
        emoji: "🗂️",
        isDefault: false,
      };
      pipeline.createGroup.mockResolvedValue(created);
      pipeline.listGroups.mockResolvedValue([created]);
      await userEvent.click(
        dialog.getByRole("button", { name: "Criar “Sucesso”" }),
      );
      await waitFor(() => expect(trigger).toHaveTextContent("🗂️ Sucesso"));
      expect(pipeline.createGroup).toHaveBeenCalledWith({
        name: "Sucesso",
        color: "blue",
        emoji: "🗂️",
      });
      expect(marketplace.apply).not.toHaveBeenCalled();
      await userEvent.click(dialog.getByRole("button", { name: "Ver prévia" }));
      expect(dialog.getByText(/🗂️ Sucesso/)).toBeVisible();
      await userEvent.click(
        dialog.getByRole("button", { name: "Voltar aos ajustes" }),
      );
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await waitFor(() =>
        expect(marketplace.apply.mock.calls[0]?.[1]).toMatchObject({
          groupId: "g-new",
        }),
      );
    });

    it("keeps the draft after a failed creation and never applies on Enter in the popover", async () => {
      pipeline.listGroups.mockResolvedValue([]);
      pipeline.createGroup.mockRejectedValueOnce(
        new AppError("taken", "PIPELINE_GROUP_NAME_TAKEN", 409),
      );
      const dialog = await openSale();
      const trigger = await dialog.findByRole("button", { name: "Grupo" });
      expect(trigger).toHaveTextContent("Grupo padrão");
      await userEvent.click(trigger);
      await userEvent.click(
        await dialog.findByRole("button", { name: "Criar grupo" }),
      );
      const name = dialog.getByRole("textbox", { name: "Criar grupo" });
      await userEvent.type(name, "Equipe{Enter}");
      await waitFor(() =>
        expect(pipeline.createGroup).toHaveBeenCalledTimes(1),
      );
      expect(name).toHaveValue("Equipe");
      expect(trigger).toHaveTextContent("Grupo padrão");
      expect(marketplace.apply).not.toHaveBeenCalled();
    });

    it("does not install in an unintended group when group loading fails", async () => {
      pipeline.listGroups.mockRejectedValueOnce(new Error("offline"));
      const dialog = await openSale();
      await dialog.findByText("Não foi possível carregar os grupos.");
      const apply = dialog.getByRole("button", { name: "Aplicar" });
      expect(apply).toBeDisabled();
      await userEvent.click(
        dialog.getByRole("button", { name: "Tentar novamente" }),
      );
      await dialog.findByRole("button", { name: "Grupo" });
      expect(apply).toBeEnabled();
      expect(marketplace.apply).not.toHaveBeenCalled();
    });

    it("shows its stages as on the board, and is applied with the suggested name", async () => {
      marketplace.apply.mockResolvedValue({
        id: "ap-2",
        modelKey: sale.key,
        appliedAt: "2026-12-27T12:00:00Z",
        parts: saleParts.map((part) => ({ ...part, id: `id-${part.key}` })),
      });
      const dialog = await openSale();
      const stages = within(dialog.getByRole("list", { name: "Etapas" }));
      expect(
        stages.getAllByRole("listitem").map(({ textContent }) => textContent),
      ).toEqual(["Base", "Triagem", "Concluído"]);
      expect(dialog.getByText(/perdido quer dizer/)).toBeInTheDocument();
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(marketplace.apply).toHaveBeenCalledWith(sale.key, {
        requestId: expect.any(String),
        skip: [],
        names: { pipeline: "Suporte 2" },
      });
      expect(await dialog.findByText("Criada")).toBeInTheDocument();
      expect(dialog.getByText("Criado")).toBeInTheDocument();
      expect(
        dialog.getByRole("button", { name: "Abrir pipeline" }),
      ).toBeInTheDocument();
    });

    it("says a taken name beside the field, and goes with the new one", async () => {
      marketplace.apply.mockRejectedValueOnce(
        new AppError("taken", "PIPELINE_NAME_TAKEN", 409),
      );
      const dialog = await openSale();
      const name = dialog.getByRole("textbox", { name: "Nome da pipeline" });
      const button = dialog.getByRole("button", { name: "Aplicar" });
      await userEvent.click(button);
      const error = "Já existe uma pipeline com esse nome.";
      expect(await dialog.findByText(error)).toBeInTheDocument();
      await waitFor(() => expect(name).toHaveFocus());
      await userEvent.clear(name);
      expect(button).toBeDisabled();
      await userEvent.type(name, "Suporte SP");
      expect(dialog.queryByText(error)).toBeNull();
      await userEvent.type(name, "{Enter}");
      await waitFor(() => expect(marketplace.apply).toHaveBeenCalledTimes(2));
      expect(marketplace.apply.mock.calls[1]?.[1]).toMatchObject({
        names: { pipeline: "Suporte SP" },
      });
    });

    it("goes to the default group when the one chosen is gone", async () => {
      marketplace.apply.mockRejectedValueOnce(
        new AppError("gone", "PIPELINE_GROUP_NOT_FOUND", 404),
      );
      const dialog = await openSale();
      const button = dialog.getByRole("button", { name: "Aplicar" });
      await userEvent.click(
        await dialog.findByRole("button", { name: "Grupo" }),
      );
      await userEvent.click(
        await dialog.findByRole("option", { name: "💼 Vendas" }),
      );
      await userEvent.click(button);
      await waitFor(() => expect(button).toBeEnabled());
      await userEvent.click(button);
      await waitFor(() => expect(marketplace.apply).toHaveBeenCalledTimes(2));
      expect(marketplace.apply.mock.calls[1]?.[1]).not.toHaveProperty(
        "groupId",
      );
    });

    it("goes to the group chosen", async () => {
      const dialog = await openSale();
      await userEvent.click(
        await dialog.findByRole("button", { name: "Grupo" }),
      );
      await userEvent.click(
        await dialog.findByRole("option", { name: "💼 Vendas" }),
      );
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await waitFor(() =>
        expect(marketplace.apply.mock.calls[0]?.[1]).toMatchObject({
          groupId: "g-2",
        }),
      );
    });
  });

  describe("e-mails", () => {
    const EMAILS = { initialEntries: ["/marketplace?tab=emails"] };
    const text = (content: string) => ({
      format: "TEXT" as const,
      html: null,
      text: content,
    });
    const first = makeMarketplaceModel({
      key: "emails-primeiro-contato",
      kind: "emails",
      name: "Primeiro contato",
      tags: undefined,
      intent: "capture",
      emails: [
        {
          name: "Primeiro contato",
          subject: '{{contato.primeiro_nome | "Oi"}}, uma pergunta',
          format: "TEXT",
        },
      ],
    });
    const newsletter = makeMarketplaceModel({
      key: "emails-newsletter",
      kind: "emails",
      name: "Newsletter",
      tags: undefined,
      intent: "attract",
      emails: [{ name: "Newsletter", subject: "Novidades", format: "HTML" }],
    });
    const series = makeMarketplaceModel({
      key: "emails-serie-fria",
      kind: "emails",
      name: "Fria",
      tags: undefined,
      intent: "capture",
      emails: [
        { name: "Fria · 1. Oi", subject: "Oi", format: "TEXT", day: 0 },
        { name: "Fria · 2. Retorno", subject: "E aí?", format: "TEXT", day: 3 },
      ],
    });
    const firstPart: MarketplacePart = {
      key: "email:primeiro contato",
      type: "email",
      label: "Primeiro contato 2",
      subject: first.emails?.[0]?.subject ?? "",
      format: "TEXT",
      body: text("Sou [seu nome]."),
      isNew: true,
    };
    const seriesParts: MarketplacePart[] = (series.emails ?? []).map(
      ({ name, ...email }) => ({
        key: `email:${name.toLowerCase()}`,
        type: "email",
        label: name,
        ...email,
        body: text(`Corpo de ${name}`),
        isNew: true,
      }),
    );
    const open = async (model: typeof first, modelParts: MarketplacePart[]) => {
      marketplace.list.mockResolvedValue({
        models: [first, newsletter, series],
      });
      marketplace.get.mockResolvedValue({ model, parts: modelParts });
      marketplace.apply.mockResolvedValue({
        id: "ap-1",
        modelKey: model.key,
        appliedAt: "2026-12-27T12:00:00Z",
        parts: modelParts.map((part) => ({
          ...part,
          body: undefined,
          id: "t 1",
        })),
      });
      renderWithProviders(
        <>
          <MarketplacePage />
          <Location />
        </>,
        EMAILS,
      );
      await userEvent.click(
        await screen.findByRole("button", { name: `Instalar ${model.name}` }),
      );
      const dialog = within(await screen.findByRole("dialog"));
      await dialog.findByText(/Troque os textos entre colchetes/);
      return dialog;
    };
    beforeEach(() => {
      active.role = "ADMIN";
      active.features = ["CONTACTS"];
      marketplace.list.mockResolvedValue({
        models: [first, newsletter, series],
      });
    });

    it("are grouped by format and keep subjects and timing for the preview", async () => {
      renderWithProviders(<MarketplacePage />, EMAILS);
      await screen.findByText("Newsletter");
      expect(screen.queryByText("Bia, uma pergunta")).toBeNull();
      expect(screen.queryByText("2 e-mails em 3 dias")).toBeNull();
      expect(
        screen
          .getAllByRole("heading", { level: 2 })
          .map(({ textContent }) => textContent),
      ).toEqual(["E-mails", "Séries", "Texto puro", "HTML"]);
    });

    it("are filtered by format and by intent, only on their tab", async () => {
      renderWithProviders(<MarketplacePage />, EMAILS);
      await screen.findByText("Newsletter");
      await userEvent.click(screen.getByRole("button", { name: /^Formato/ }));
      await userEvent.click(
        await screen.findByRole("menuitemradio", { name: "Séries" }),
      );
      expect(screen.getByText("Fria")).toBeInTheDocument();
      expect(screen.queryByText("Newsletter")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: /^Objetivo/ }));
      await userEvent.click(
        await screen.findByRole("menuitemradio", { name: "Atrair" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Limpar filtros" }),
      );
      expect(screen.getByText("Newsletter")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("tab", { name: /^Etiquetas/ }));
      expect(screen.queryByRole("button", { name: /^Formato/ })).toBeNull();
    });

    it("are applied one by one under the name chosen, and lead to a campaign", async () => {
      const dialog = await open(first, [firstPart]);
      expect(dialog.getByText("Bia, uma pergunta")).toBeInTheDocument();
      expect(dialog.getByText(/Sou \[seu nome\]/)).toBeInTheDocument();
      expect(dialog.queryByText(/sequência não é enviada/)).toBeNull();
      const name = dialog.getByRole("textbox", { name: "Nome do template" });
      expect(name).toHaveValue("Primeiro contato 2");
      await userEvent.clear(name);
      await userEvent.type(name, "Clínicas");
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(marketplace.apply).toHaveBeenCalledWith(first.key, {
        requestId: expect.any(String),
        skip: [],
        names: { emailTemplate: "Clínicas" },
      });
      expect(
        await dialog.findByRole("button", { name: "Editar e-mail" }),
      ).toBeInTheDocument();
      await userEvent.click(
        dialog.getByRole("button", { name: "Criar campanha com este e-mail" }),
      );
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/email-marketing?newCampaign=t%201",
      );
    });

    it("do not offer a campaign to who cannot create one", async () => {
      active.role = "USER";
      const dialog = await open(first, [firstPart]);
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await userEvent.click(
        await dialog.findByRole("button", { name: "Editar e-mail" }),
      );
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/email-marketing?tab=templates&template=t%201",
      );
      expect(
        dialog.queryByRole("button", { name: /Criar campanha/ }),
      ).toBeNull();
    });

    it("of a series show their day, and each is seen and left out on its own", async () => {
      const dialog = await open(series, seriesParts);
      expect(dialog.queryByRole("textbox")).toBeNull();
      expect(dialog.getByText("No início · Texto puro")).toBeInTheDocument();
      expect(dialog.getByText("Dia 3 · Texto puro")).toBeInTheDocument();
      expect(dialog.getByText(/sequência não é enviada/)).toBeInTheDocument();
      const see = dialog.getByRole("button", {
        name: "Ver Fria · 2. Retorno",
      });
      expect(see).toHaveAttribute("aria-expanded", "false");
      await userEvent.click(see);
      expect(
        dialog.getByText(/Corpo de Fria · 2\. Retorno/),
      ).toBeInTheDocument();
      await userEvent.click(
        dialog.getByRole("checkbox", { name: "Fria · 1. Oi" }),
      );
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(marketplace.apply).toHaveBeenCalledWith(series.key, {
        requestId: expect.any(String),
        skip: ["email:fria · 1. oi"],
      });
      expect(
        await dialog.findByRole("link", { name: "Fria · 2. Retorno" }),
      ).toHaveAttribute(
        "href",
        "/email-marketing?tab=templates&template=t%201",
      );
      expect(
        dialog.getByRole("button", { name: "Ver e-mails" }),
      ).toBeInTheDocument();
      expect(
        dialog.queryByRole("button", { name: /Criar campanha/ }),
      ).toBeNull();
    });
  });

  describe("custom fields", () => {
    const template = {
      name: "Reunião",
      description: "Quando foi.",
      record: "deal" as const,
      fields: [
        { label: "Data", type: "DATE" as const },
        {
          label: "Formato",
          type: "OPTION" as const,
          options: ["Vídeo", "Presencial"],
        },
      ],
    };
    const meeting = makeMarketplaceModel({
      key: "customFields-reuniao",
      kind: "customFields",
      name: "Reunião",
      tags: undefined,
      fieldTemplates: [template],
    });
    const patient = makeMarketplaceModel({
      key: "customFields-paciente",
      kind: "customFields",
      name: "Paciente",
      tags: undefined,
      fieldTemplates: [{ ...template, name: "Paciente", record: "contact" }],
    });
    const { name: _name, ...inside } = template;
    const meetingPart: MarketplacePart = {
      key: "fields:reunião",
      type: "fieldTemplate",
      label: "Reunião 2",
      ...inside,
      isNew: true,
    };
    const room = { account: 60, contact: 0, deal: 3 };
    const openMeeting = async (
      detail: Partial<MarketplaceModelDetail> = {},
    ) => {
      marketplace.list.mockResolvedValue({ models: [meeting, patient] });
      marketplace.get.mockResolvedValue({
        model: meeting,
        parts: [meetingPart],
        fieldRoom: room,
        ...detail,
      });
      renderWithProviders(<MarketplacePage />, {
        initialEntries: ["/marketplace?tab=customFields"],
      });
      await userEvent.click(
        await screen.findByRole("button", { name: "Instalar Reunião" }),
      );
      const dialog = within(await screen.findByRole("dialog"));
      await dialog.findByRole("button", { name: "Aplicar" });
      await dialog.findAllByText(/Formato/);
      return dialog;
    };
    const autoLink = { name: "Vincular a todo negócio novo" };

    it("are under what they are for", async () => {
      await openMeeting();
      const headings = screen
        .getAllByRole("heading", { level: 2, hidden: true })
        .map(({ textContent }) => textContent);
      expect(headings).toEqual(
        expect.arrayContaining(["Para contatos", "Para negócios"]),
      );
    });

    it("show each field, and go with the name and without linking to every record", async () => {
      const dialog = await openMeeting();
      const fields = within(dialog.getByRole("list", { name: "Campos" }));
      expect(
        fields.getAllByRole("listitem").map(({ textContent }) => textContent),
      ).toEqual(["DataData", "FormatoVídeo, PresencialSeleção"]);
      expect(dialog.getByText(/Restam 3 de 5 vagas/)).toBeInTheDocument();
      expect(dialog.getByRole("checkbox", autoLink)).not.toBeChecked();
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await waitFor(() =>
        expect(marketplace.apply).toHaveBeenCalledWith(meeting.key, {
          requestId: expect.any(String),
          skip: [],
          names: { fieldTemplate: "Reunião 2" },
          autoLink: false,
        }),
      );
    });

    it("link to every new record when asked, and lead to the model made", async () => {
      marketplace.apply.mockResolvedValue({
        id: "ap-1",
        modelKey: meeting.key,
        appliedAt: "2026-12-27T12:00:00Z",
        parts: [{ ...meetingPart, id: "t-1" }],
      });
      const dialog = await openMeeting();
      await userEvent.click(dialog.getByRole("checkbox", autoLink));
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(
        await dialog.findByRole("button", { name: "Abrir modelo de campos" }),
      ).toBeInTheDocument();
      expect(marketplace.apply.mock.calls[0]?.[1]).toMatchObject({
        autoLink: true,
      });
    });

    it("do not link to every record when the account has no place left", async () => {
      const dialog = await openMeeting({ fieldRoom: { ...room, deal: 0 } });
      expect(dialog.getByRole("checkbox", autoLink)).toBeDisabled();
      expect(dialog.getByText(/já estão em uso/)).toBeInTheDocument();
    });

    it("say a taken name beside the field", async () => {
      marketplace.apply.mockRejectedValueOnce(
        new AppError("taken", "CUSTOM_FIELD_TEMPLATE_NAME_TAKEN", 409),
      );
      const dialog = await openMeeting();
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(
        await dialog.findByText("Já existe um modelo de campos com esse nome."),
      ).toBeInTheDocument();
    });

    it("warn about sensitive data, only when there is any", async () => {
      const dialog = await openMeeting({
        parts: [{ ...meetingPart, isSensitive: true }],
      });
      expect(dialog.getByText(/dados sensíveis/)).toBeInTheDocument();
    });

    it("do not go over the limit of the account", async () => {
      const dialog = await openMeeting({ fieldRoom: { ...room, account: 0 } });
      expect(
        dialog.getByText(/já tem 100 modelos de campos em uso/),
      ).toBeInTheDocument();
      expect(dialog.getByRole("button", { name: "Aplicar" })).toBeDisabled();
    });

    it("send no link to every record once the last place is gone", async () => {
      marketplace.apply.mockRejectedValueOnce(
        new AppError("full", "CUSTOM_FIELD_TEMPLATE_LIMIT", 409),
      );
      const dialog = await openMeeting({ fieldRoom: { ...room, deal: 1 } });
      await userEvent.click(dialog.getByRole("checkbox", autoLink));
      marketplace.get.mockResolvedValue({
        model: meeting,
        parts: [meetingPart],
        fieldRoom: { ...room, deal: 0 },
      });
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      expect(await dialog.findByText(/já estão em uso/)).toBeInTheDocument();
      expect(dialog.getByRole("checkbox", autoLink)).not.toBeChecked();
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await waitFor(() => expect(marketplace.apply).toHaveBeenCalledTimes(2));
      expect(marketplace.apply.mock.calls[1]?.[1]).toMatchObject({
        autoLink: false,
      });
    });

    describe("in the kit of a pipeline", () => {
      const other: MarketplacePart = {
        ...meetingPart,
        key: "fields:proposta",
        label: "Proposta",
      };
      const blocked: MarketplacePart = {
        key: "tag:quente",
        type: "tag",
        label: "Quente",
        color: TAG_COLOR,
        isNew: true,
        isBlocked: true,
      };
      const kit = {
        model: sale,
        parts: [...saleParts, meetingPart, other, blocked],
        fieldRoom: { ...room, account: 1 },
      };

      it("apply only as many as fit, and without what the seat cannot create", async () => {
        const dialog = await openMeeting(kit);
        const button = dialog.getByRole("button", { name: "Aplicar" });
        expect(button).toBeDisabled();
        expect(
          dialog.getByText(/Só cabe mais 1 modelo de campos/),
        ).toBeInTheDocument();
        const tag = dialog.getByRole("checkbox", { name: "Quente" });
        expect(tag).not.toBeChecked();
        expect(tag).toBeDisabled();
        expect(
          dialog.getByText(/não permite criar etiquetas/),
        ).toBeInTheDocument();
        await userEvent.click(
          dialog.getByRole("checkbox", { name: /Proposta/ }),
        );
        expect(button).toBeEnabled();
        await userEvent.click(button);
        await waitFor(() =>
          expect(marketplace.apply).toHaveBeenCalledWith(meeting.key, {
            requestId: expect.any(String),
            skip: ["fields:proposta"],
            names: { pipeline: "Suporte 2" },
          }),
        );
      });

      it("warn about the new ones with sensitive data while they are ticked", async () => {
        const dialog = await openMeeting({
          ...kit,
          parts: [
            ...saleParts,
            { ...meetingPart, isSensitive: true },
            { ...other, isSensitive: true, isNew: false },
          ],
          fieldRoom: room,
        });
        expect(
          dialog.getByText(/^Reunião 2 pede dados sensíveis/),
        ).toBeInTheDocument();
        await userEvent.click(
          dialog.getByRole("checkbox", { name: "Reunião 2" }),
        );
        expect(dialog.queryByText(/dados sensíveis/)).toBeNull();
      });

      it("say when the one the account has is archived", async () => {
        const dialog = await openMeeting({
          ...kit,
          parts: [
            ...saleParts,
            meetingPart,
            { ...other, isNew: false, isArchived: true },
          ],
          fieldRoom: room,
        });
        expect(dialog.getByText(/Está arquivado/)).toBeInTheDocument();
      });

      it("have a link each once applied", async () => {
        marketplace.apply.mockResolvedValue({
          id: "ap-1",
          modelKey: sale.key,
          appliedAt: "2026-12-27T12:00:00Z",
          parts: [
            ...saleParts.map((part) => ({ ...part, id: "p-1" })),
            { ...meetingPart, id: "t-1" },
            { ...blocked, isBlocked: undefined, id: "tag-1" },
          ],
        });
        const dialog = await openMeeting({
          ...kit,
          fieldRoom: room,
        });
        await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
        expect(
          await dialog.findByRole("button", { name: "Abrir pipeline" }),
        ).toBeInTheDocument();
        expect(dialog.getByRole("link", { name: "Reunião 2" })).toHaveAttribute(
          "href",
          "/settings/custom-fields/t-1",
        );
        expect(
          dialog.getByRole("link", { name: "Ver etiquetas" }),
        ).toHaveAttribute("href", "/contacts?manage=tags");
      });
    });
  });
});
