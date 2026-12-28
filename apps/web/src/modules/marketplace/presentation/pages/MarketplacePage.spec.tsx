import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
}));
const pipeline = vi.hoisted(() => ({ listGroups: vi.fn() }));
vi.mock("@/core/di/repositories", () => ({
  repositories: { marketplace, pipeline },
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
  stages: [{ name: "Triagem", color: "blue" }],
  lostReasons: ["Sem retorno"],
});
const saleParts: MarketplacePart[] = [
  {
    key: "pipeline",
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
const TAGS = { initialEntries: ["/marketplace?tab=tags"] };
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
  it("lists the models with what is inside and when each was applied", async () => {
    renderWithProviders(<MarketplacePage />, TAGS);
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
    expect(screen.getByText("Convênio")).toBeInTheDocument();
    expect(
      screen.getByText("Aplicado em 20/12/2026 por Ana"),
    ).toBeInTheDocument();
  });

  it("finds a model by a tag inside it, and clears a search with no result", async () => {
    renderWithProviders(<MarketplacePage />, TAGS);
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
    );
    expect(await screen.findByText("Suporte")).toBeInTheDocument();
    expect(
      screen.getAllByRole("tab").map(({ textContent }) => textContent),
    ).toEqual(["Pipelines1", "Campos personalizados0", "Motivos de perda0"]);
    await userEvent.type(
      screen.getByRole("textbox", { name: "Buscar modelo" }),
      "convenio",
    );
    expect(screen.getByText("Nenhum modelo encontrado")).toBeInTheDocument();
  });

  it("shows only the tags to who can create only tags", async () => {
    renderWithProviders(
      <FeatureContext.Provider value={["TAGS"]}>
        <MarketplacePage />
      </FeatureContext.Provider>,
    );
    expect(await screen.findByText("Temperatura")).toBeInTheDocument();
    expect(
      screen.getAllByRole("tab").map(({ textContent }) => textContent),
    ).toEqual(["Etiquetas2"]);
  });

  it("changes the tab without losing the search", async () => {
    renderWithProviders(<MarketplacePage />);
    await screen.findByText("Suporte");
    await userEvent.type(
      screen.getByRole("textbox", { name: "Buscar modelo" }),
      "convenio",
    );
    await userEvent.click(screen.getByRole("tab", { name: /Etiquetas/ }));
    expect(await screen.findByText("Clínica")).toBeInTheDocument();
    expect(screen.queryByText("Temperatura")).toBeNull();
  });

  describe("a pipeline", () => {
    const openSale = async () => {
      marketplace.get.mockResolvedValue({ model: sale, parts: saleParts });
      renderWithProviders(<MarketplacePage />);
      await userEvent.click(
        await screen.findByRole("button", { name: "Abrir Suporte" }),
      );
      const dialog = within(await screen.findByRole("dialog"));
      await dialog.findByRole("textbox", { name: "Nome da pipeline" });
      return dialog;
    };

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
      await userEvent.selectOptions(
        await dialog.findByRole("combobox", { name: "Grupo" }),
        "g-2",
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
      await userEvent.selectOptions(
        await dialog.findByRole("combobox", { name: "Grupo" }),
        "g-2",
      );
      await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
      await waitFor(() =>
        expect(marketplace.apply.mock.calls[0]?.[1]).toMatchObject({
          groupId: "g-2",
        }),
      );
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
        await screen.findByRole("button", { name: "Abrir Reunião" }),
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
