import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DEFAULT_AGENT_POLICY,
  MAX_AGENTS_PER_ACCOUNT,
  PLATFORM_FEATURES,
  type PlatformFeature,
} from "@kacto/shared-types";
import { FeatureContext } from "@/core/access/FeatureContext";
import type {
  MarketplaceModelDetail,
  MarketplacePart,
} from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { makeMarketplaceAgent, makeMarketplaceModel } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const marketplace = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  apply: vi.fn(),
}));
const pipeline = vi.hoisted(() => ({ listGroups: vi.fn(), list: vi.fn() }));
const devices = vi.hoisted(() => ({ list: vi.fn() }));
const active = vi.hoisted(() => ({ role: "ADMIN", features: ["CONTACTS"] }));
vi.mock("@/core/di/repositories", () => ({
  repositories: { marketplace, pipeline, devices },
}));
vi.mock("@/modules/auth", () => ({
  useAuth: () => ({
    user: { name: "Bia Lima", email: "bia@example.com", active },
  }),
}));

const { MarketplacePage } = await import("./MarketplacePage");

type AgentPart = Extract<MarketplacePart, { type: "agent" }>;

const { name: _name, ...reception } = makeMarketplaceAgent({
  pairs: ["pipeline-suporte", "kits-fora"],
});
const agentPart = (overrides: Partial<AgentPart> = {}): AgentPart => ({
  key: "agent:recepção",
  type: "agent",
  label: "Recepção",
  ...reception,
  setup: {
    policy: {
      ...DEFAULT_AGENT_POLICY,
      send_message: "approval",
      delete_contacts: "blocked",
    },
    instructions: "# Objetivo\nReceba quem chega.",
  },
  isNew: true,
  ...overrides,
});
const model = makeMarketplaceModel({
  key: "agents-recepcao",
  kind: "agents",
  area: "service",
  name: "Recepção",
  tags: undefined,
  agents: [makeMarketplaceAgent()],
});
const support = makeMarketplaceModel({
  key: "pipeline-suporte",
  kind: "pipeline",
  name: "Suporte",
  tags: undefined,
  pipelines: [{ name: "Suporte", stages: [] }],
});
const kit = makeMarketplaceModel({
  key: "kits-loja",
  kind: "kits",
  area: "operations",
  name: "Loja",
  pipelines: [
    { name: "Venda", stages: [] },
    { name: "Troca", stages: [] },
  ],
  agents: [makeMarketplaceAgent()],
});
const pipelinePart = (name: string, label = name): MarketplacePart => ({
  key: `pipeline:${name.toLowerCase()}`,
  type: "pipeline",
  label,
  stages: [{ name: "Base", color: "gray" }],
  isNew: true,
});
const kitParts = [
  pipelinePart("Venda", "Venda 2"),
  pipelinePart("Troca"),
  agentPart({ follows: ["pipeline:venda", "pipeline:troca"] }),
];

const open = async (
  detail: Partial<MarketplaceModelDetail> = {},
  features: readonly PlatformFeature[] = PLATFORM_FEATURES,
) => {
  const shown = { model, parts: [agentPart()], agentRoom: 10, ...detail };
  marketplace.get.mockResolvedValue(shown);
  marketplace.apply.mockResolvedValue({
    id: "ap-1",
    modelKey: shown.model.key,
    appliedAt: "2026-12-27T12:00:00Z",
    parts: shown.parts.map((part) => ({
      ...part,
      ...(part.type === "agent" && { setup: undefined, agentKey: "recepcao" }),
      id: `id-${part.type}`,
    })),
  });
  renderWithProviders(
    <FeatureContext.Provider value={features}>
      <MarketplacePage />
    </FeatureContext.Provider>,
    { initialEntries: [`/marketplace?model=${shown.model.key}`] },
  );
  const dialog = within(await screen.findByRole("dialog"));
  await userEvent.click(
    await dialog.findByRole("button", { name: "Instalar" }),
  );
  await dialog.findByText(/Escolha o que entra/);
  return dialog;
};

beforeEach(() => {
  vi.resetAllMocks();
  active.role = "ADMIN";
  marketplace.list.mockResolvedValue({ models: [kit, model, support] });
  pipeline.listGroups.mockResolvedValue([
    {
      id: "g-1",
      name: "Geral",
      emoji: "📁",
      isDefault: true,
      pipelines: [{ id: "p-1", name: "Venda" }],
    },
    { id: "g-2", name: "Loja", emoji: "🛒", isDefault: false, pipelines: [] },
  ]);
  devices.list.mockResolvedValue([]);
});

describe("MarketplacePage: agents", () => {
  it("are grouped by purpose with triggers kept for details", async () => {
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?tab=agents"],
    });
    await screen.findByText("Recepção");
    expect(screen.queryByText(/^Acorda com: /)).toBeNull();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map(({ textContent }) => textContent),
    ).toEqual(["Agentes", "Atendimento"]);
  });

  it("are only for an administrator", async () => {
    active.role = "USER";
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?tab=agents"],
    });
    expect(await screen.findByText("Loja")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /^Agentes/ })).toBeNull();
  });

  it("say what they do by themselves, what they ask and what they never do", async () => {
    const dialog = await open();
    expect(
      dialog.getByText("Pede a uma pessoa antes").nextSibling,
    ).toHaveTextContent("Responder no chat");
    expect(dialog.getByText("Nunca faz").nextSibling).toHaveTextContent(
      "Excluir contatos",
    );
    expect(dialog.getByText("Faz sozinho")).toBeInTheDocument();
    expect(
      dialog.getByText(/Também do que ainda não está com ninguém\./),
    ).toBeInTheDocument();
    expect(dialog.queryByText(/# Objetivo/)).toBeNull();
    await userEvent.click(
      dialog.getByRole("button", { name: "Ver instruções" }),
    );
    expect(dialog.getByText(/# Objetivo/)).toBeInTheDocument();
  });

  it("lead to the models they go with, but not to one the user cannot create", async () => {
    const dialog = await open();
    const links = within(dialog.getByRole("list")).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute(
      "href",
      "/marketplace?tab=pipeline&model=pipeline-suporte",
    );
  });

  it("warn about the modules the account does not have, and about the clock", async () => {
    const dialog = await open({ parts: [agentPart({ isTimed: true })] }, [
      "AI_ACTIONS",
    ]);
    expect(
      dialog.getByText(/^Sua conta não tem .*não faz parte do trabalho/),
    ).toBeInTheDocument();
    expect(dialog.getByText(/hora marcada/)).toBeInTheDocument();
  });

  it("are applied with the name chosen, and say what is left to do", async () => {
    const dialog = await open({ parts: [agentPart({ isTimed: true })] });
    const name = dialog.getByRole("textbox", { name: "Nome do agente" });
    await userEvent.clear(name);
    await userEvent.type(name, "Recepção SP");
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(marketplace.apply).toHaveBeenCalledWith(model.key, {
      requestId: expect.any(String),
      skip: [],
      names: { agent: "Recepção SP" },
      reach: { unassigned: true, pipelineIds: [], deviceIds: [] },
    });
    expect(
      await dialog.findByText("Falta pouco para o agente trabalhar"),
    ).toBeInTheDocument();
    expect(dialog.getByText(/\/mcp\/a\/recepcao$/)).toBeInTheDocument();
    expect(
      dialog.getByRole("link", { name: "Ver como conectar" }),
    ).toHaveAttribute("href", "/settings?tab=mcp");
    expect(dialog.getByText(/começa pausada/)).toBeInTheDocument();
    expect(dialog.getByText(/^Agende no seu programa/)).toBeInTheDocument();
    expect(
      dialog.getByRole("link", { name: "Abrir Recepção" }),
    ).toHaveAttribute("href", "/ai-actions?tab=agents&agent=id-agent");
    expect(
      dialog.getByRole("button", { name: "Abrir agente" }),
    ).toBeInTheDocument();
  });

  it("keeps agent setup available without sending API-only users to a disabled MCP section", async () => {
    const dialog = await open({}, ["AI_ACTIONS", "PUBLIC_API"]);
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(
      await dialog.findByRole("link", { name: "Abrir Recepção" }),
    ).toBeVisible();
    expect(
      dialog.queryByRole("link", { name: "Ver como conectar" }),
    ).toBeNull();
    expect(dialog.queryByText(/\/mcp\/a\/recepcao$/)).toBeNull();
  });

  it("do not ask where to hear when they work only on what is given to them, and say how to give it", async () => {
    const dialog = await open({
      parts: [agentPart({ hearsUnassigned: false })],
    });
    expect(dialog.queryByRole("radio")).toBeNull();
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(marketplace.apply.mock.calls[0]?.[1]).not.toHaveProperty("reach");
    expect(
      await dialog.findByText(/^Recepção não pega sozinho .* responsável/),
    ).toBeInTheDocument();
  });

  it("say that their text has something to fill in, before and after", async () => {
    const dialog = await open({ parts: [agentPart({ hasBlanks: true })] });
    expect(
      dialog.getByText(/^As instruções têm trechos entre colchetes/),
    ).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(
      await dialog.findByText(/^Nas instruções de Recepção, troque/),
    ).toBeInTheDocument();
    expect(dialog.queryByText(/não pega sozinho/)).toBeNull();
  });

  it("are not applied to chosen pipelines with none chosen", async () => {
    const dialog = await open({
      parts: [agentPart({ hears: ["deal.created"] })],
    });
    // It hears of no conversation: the device does not matter.
    expect(dialog.queryByText(/Dispositivos|Conexões/)).toBeNull();
    await userEvent.click(
      dialog.getByRole("radio", { name: /escolhid|selecionad/i }),
    );
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(marketplace.apply).not.toHaveBeenCalled();
    expect(dialog.getByText(/Escolha (ao menos|pelo menos)/)).toBeVisible();
  });

  it("do not go over the limit of the account", async () => {
    const dialog = await open({ agentRoom: 0 });
    expect(
      dialog.getByText(
        new RegExp(`já tem ${MAX_AGENTS_PER_ACCOUNT} agentes.*aplicar este`),
      ),
    ).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Aplicar" })).toBeDisabled();
  });
});

describe("MarketplacePage: kits", () => {
  it("show a summary without listing the kit contents", async () => {
    renderWithProviders(<MarketplacePage />, {
      initialEntries: ["/marketplace?tab=kits"],
    });
    await screen.findByText("Loja");
    expect(screen.queryByText("Venda · Troca")).toBeNull();
    expect(screen.queryByText(/1 agente/)).toBeNull();
  });

  it("go whole to the group chosen, without what was left out", async () => {
    const dialog = await open({ model: kit, parts: kitParts });
    await userEvent.click(await dialog.findByRole("button", { name: "Grupo" }));
    await userEvent.click(
      await dialog.findByRole("option", { name: "🛒 Loja" }),
    );
    await userEvent.click(
      dialog.getByRole("button", { name: "Ver como Recepção trabalha" }),
    );
    // By the names they get in this account.
    expect(dialog.getByText(/só em: Venda 2, Troca\./)).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Troca" }));
    expect(dialog.getByText(/só em: Venda 2\./)).toHaveTextContent(
      /E das conversas sem responsável, em todos os dispositivos\.$/,
    );
    await userEvent.click(dialog.getByRole("checkbox", { name: "Venda 2" }));
    expect(
      dialog.getByText(/em todas as pipelines da conta/),
    ).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Venda 2" }));
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    expect(marketplace.apply).toHaveBeenCalledWith(kit.key, {
      requestId: expect.any(String),
      skip: ["pipeline:troca"],
      groupId: "g-2",
    });
    expect(
      await dialog.findByRole("button", { name: "Abrir pipeline" }),
    ).toBeInTheDocument();
  });

  it("have a whole section left out, and taken back, at once", async () => {
    const dialog = await open({ model: kit, parts: kitParts });
    await userEvent.click(
      dialog.getByRole("button", { name: "Desmarcar tudo: Pipelines" }),
    );
    expect(dialog.getByRole("checkbox", { name: "Venda 2" })).not.toBeChecked();
    expect(dialog.queryByRole("button", { name: "Grupo" })).toBeNull();
    await userEvent.click(
      dialog.getByRole("button", { name: "Marcar tudo: Pipelines" }),
    );
    expect(dialog.getByRole("checkbox", { name: "Troca" })).toBeChecked();
  });

  it("does not submit a group after all the pipelines have been left out", async () => {
    const dialog = await open({ model: kit, parts: kitParts });
    await userEvent.click(await dialog.findByRole("button", { name: "Grupo" }));
    await userEvent.click(
      await dialog.findByRole("option", { name: "🛒 Loja" }),
    );
    await userEvent.click(
      dialog.getByRole("button", { name: "Desmarcar tudo: Pipelines" }),
    );
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(marketplace.apply).toHaveBeenCalledOnce());
    expect(marketplace.apply.mock.calls[0]?.[1]).not.toHaveProperty("groupId");
  });

  it("are applied without the agents when the account has no place for them", async () => {
    const dialog = await open({ model: kit, parts: kitParts, agentRoom: 0 });
    const button = dialog.getByRole("button", { name: "Aplicar" });
    expect(dialog.getByText(/Desmarque os daqui/)).toBeInTheDocument();
    expect(button).toBeDisabled();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Recepção" }));
    await waitFor(() => expect(button).toBeEnabled());
  });

  it("leave the agents out for who is not an administrator, and say why", async () => {
    active.role = "USER";
    const dialog = await open({
      model: kit,
      parts: [...kitParts.slice(0, 2), agentPart({ isBlocked: true })],
      agentRoom: 0,
    });
    expect(dialog.getByText(/Só um administrador/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Aplicar" })).toBeEnabled();
  });
});
