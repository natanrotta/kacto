import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { makeAiNoticeSettings } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

vi.mock("@/modules/account/pages/ApiPage", () => ({
  ApiPage: () => <button>Novo token</button>,
}));

vi.mock("@/modules/webhooks", () => ({
  AccountWebhooksPanel: () => <button>Novo webhook</button>,
}));

const aiNotices = vi.hoisted(() => ({ get: vi.fn(), preview: vi.fn() }));
const customFields = vi.hoisted(() => ({
  listTemplates: vi.fn(),
  templatePage: vi.fn(),
}));
const seat = vi.hoisted(() => ({
  active: { role: "ADMIN", features: ["AI_ACTIONS"] },
}));
vi.mock("@/core/di/repositories", () => ({
  repositories: { aiNotices, customFields },
}));

vi.mock("@/modules/auth/context/useAuth", () => ({
  useAuth: () => ({
    user: {
      id: "u1",
      active: seat.active,
      name: "Ana Teste",
      email: "ana@teste.com",
      emailVerified: true,
      hasPassword: true,
      avatarRef: "user-01",
      language: "pt-BR",
    },
    isSubmitting: false,
    updateProfile: vi.fn(),
    requestPasswordReset: vi.fn(),
  }),
}));

const { SettingsPage } = await import("./SettingsPage");

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

const navItem = (name: RegExp) =>
  within(
    screen.getByRole("navigation", { name: "Seções das configurações" }),
  ).getByRole("button", { name });

describe("SettingsPage", () => {
  it.each([
    {
      feature: "DEVICES",
      tab: "devices",
      name: /^Dispositivos/,
      hidden: /^Modelos de mensagem/,
    },
    {
      feature: "TEMPLATES",
      tab: "templates",
      name: /^Modelos de mensagem/,
      hidden: /^Dispositivos/,
    },
  ])(
    "shows only the enabled messaging section for $feature",
    ({ feature, tab, name, hidden }) => {
      const before = seat.active;
      try {
        seat.active = { role: "USER", features: [feature] };
        renderWithProviders(
          <SettingsPage
            devices={<div>panel-devices</div>}
            templates={<div>panel-templates</div>}
          />,
          { initialEntries: ["/settings?tab=" + tab] },
        );
        expect(navItem(name)).toHaveAttribute("aria-current", "page");
        expect(screen.getByText("panel-" + tab)).toBeVisible();
        expect(screen.queryByRole("button", { name: hidden })).toBeNull();
      } finally {
        seat.active = before;
      }
    },
  );

  it.each(["api", "mcp"])(
    "hides the integrations group and falls back to Perfil for %s without PUBLIC_API",
    (tab) => {
      renderWithProviders(<SettingsPage />, {
        initialEntries: ["/settings?tab=" + tab],
      });
      expect(screen.queryByRole("button", { name: /^Integrações/ })).toBeNull();
      expect(navItem(/^Perfil/)).toHaveAttribute("aria-current", "page");
    },
  );

  it("opens API without exposing MCP when only PUBLIC_API is enabled", async () => {
    seat.active.features.push("PUBLIC_API");
    try {
      renderWithProviders(
        <>
          <SettingsPage />
          <Search />
        </>,
        { initialEntries: ["/settings"] },
      );
      await userEvent.click(navItem(/^Integrações/));
      expect(screen.queryByRole("button", { name: /^MCP/ })).toBeNull();
      await userEvent.click(navItem(/^API/));
      expect(
        await screen.findByRole("button", { name: "Novo token" }),
      ).toBeVisible();
      expect(screen.getByTestId("search")).toHaveTextContent("?tab=api");
    } finally {
      seat.active.features.pop();
    }
  });

  it("opens MCP directly, shows the integrations in order and keeps the page when collapsing", async () => {
    const before = seat.active;
    try {
      seat.active = {
        role: "ADMIN",
        features: ["PUBLIC_API", "MCP", "DEVICE_WEBHOOKS"],
      };
      renderWithProviders(<SettingsPage />, {
        initialEntries: ["/settings?tab=mcp"],
      });
      expect(navItem(/^Integrações/)).toHaveAttribute("aria-expanded", "true");
      expect(navItem(/^MCP/)).toHaveAttribute("aria-current", "page");
      expect(
        screen.getAllByRole("listitem").map((item) => item.textContent),
      ).toEqual([
        "APITokens e acesso REST",
        "MCPAgentes e aplicativos",
        "WebhooksEventos para o seu sistema",
      ]);
      await userEvent.click(navItem(/^Recolher todos/));
      expect(navItem(/^Integrações/)).toHaveAttribute("aria-expanded", "false");
      expect(
        await screen.findByRole("button", { name: "Novo token" }),
      ).toBeVisible();
    } finally {
      seat.active = before;
    }
  });

  it("opens Webhooks for an ADMIN with the module, and for nobody else", async () => {
    const at = { initialEntries: ["/settings?tab=webhooks"] };
    const before = seat.active;
    try {
      seat.active = { role: "ADMIN", features: ["DEVICE_WEBHOOKS"] };
      const { unmount } = renderWithProviders(<SettingsPage />, at);
      expect(
        await screen.findByRole("button", { name: "Novo webhook" }),
      ).toBeVisible();
      expect(navItem(/^Webhooks/)).toHaveAttribute("aria-current", "page");
      unmount();

      seat.active = { role: "USER", features: ["DEVICE_WEBHOOKS"] };
      renderWithProviders(<SettingsPage />, at);
      expect(screen.queryByRole("button", { name: /^Webhooks/ })).toBeNull();
      expect(navItem(/^Perfil/)).toHaveAttribute("aria-current", "page");
    } finally {
      seat.active = before;
    }
  });

  it("opens on Perfil, under the Configurações header", () => {
    renderWithProviders(<SettingsPage />, { initialEntries: ["/settings"] });

    expect(
      screen.getByRole("heading", { name: "Configurações" }),
    ).toBeInTheDocument();
    expect(navItem(/^Perfil/)).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Perfil" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Nome" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Alterar senha" }),
    ).toBeInTheDocument();
  });

  it("opens the section named in the URL and keeps the chosen one there", async () => {
    renderWithProviders(
      <>
        <SettingsPage />
        <Search />
      </>,
      { initialEntries: ["/settings?tab=preferences"] },
    );
    expect(
      screen.getByRole("radiogroup", { name: "Tamanho do texto" }),
    ).toBeInTheDocument();

    await userEvent.click(navItem(/^Perfil/));

    expect(screen.getByTestId("search")).toHaveTextContent("");
    expect(screen.getByRole("textbox", { name: "Nome" })).toBeInTheDocument();
  });

  it("reveals just the AI group for an Aprovações link and retains the account and data groups", async () => {
    aiNotices.get.mockResolvedValue(makeAiNoticeSettings());
    aiNotices.preview.mockResolvedValue({ text: "Prévia" });
    renderWithProviders(<SettingsPage />, {
      initialEntries: ["/settings?tab=approvals"],
    });

    const nav = screen.getByRole("navigation", {
      name: "Seções das configurações",
    });
    expect(
      within(nav)
        .getAllByRole("button")
        .filter((item) => item.hasAttribute("aria-expanded"))
        .map((item) => item.textContent),
    ).toEqual(["Conta e equipe", "Gestão de dados", "Inteligência artificial"]);
    const entries = () =>
      within(nav)
        .getAllByRole("listitem")
        .map((item) => item.textContent);
    expect(entries()).toEqual([
      "Base de conhecimentoDocumentos da conta",
      "AprovaçõesWhatsApp e mensagem",
    ]);
    expect(navItem(/^Aprovações/)).toHaveAttribute("aria-current", "page");
    expect(
      await screen.findByRole("heading", { name: "WhatsApp de avisos" }),
    ).toBeInTheDocument();
    await userEvent.click(navItem(/^Conta e equipe/));
    expect(entries()).toEqual([
      "PerfilNome, avatar e senha",
      "PreferênciasTema, texto e idioma",
      "EquipePessoas e módulos",
      "Base de conhecimentoDocumentos da conta",
      "AprovaçõesWhatsApp e mensagem",
    ]);
    await userEvent.click(navItem(/^Gestão de dados/));
    expect(entries()).toHaveLength(6);
    expect(entries()[3]).toBe("LixeiraRecuperar itens excluídos");
    await userEvent.click(navItem(/^Conta e equipe/));
    expect(entries()).toEqual([
      "LixeiraRecuperar itens excluídos",
      "Base de conhecimentoDocumentos da conta",
      "AprovaçõesWhatsApp e mensagem",
    ]);
    await userEvent.click(navItem(/^Recolher todos/));
    expect(within(nav).queryAllByRole("listitem")).toHaveLength(0);
  });

  it("opens Campos personalizados for who has contacts or deals only", async () => {
    customFields.listTemplates.mockResolvedValue([]);
    customFields.templatePage.mockResolvedValue({
      items: [],
      meta: { nextCursor: null },
    });
    const at = { initialEntries: ["/settings?tab=custom-fields"] };
    seat.active = { role: "MEMBER", features: ["PIPELINE"] };
    const { unmount } = renderWithProviders(<SettingsPage />, at);
    expect(navItem(/^Campos personalizados/)).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await screen.findByText("Nenhum modelo ainda")).toBeInTheDocument();
    unmount();

    seat.active = { role: "ADMIN", features: ["AI_ACTIONS"] };
    renderWithProviders(<SettingsPage />, at);
    expect(navItem(/^Perfil/)).toHaveAttribute("aria-current", "page");
    expect(screen.queryByText(/^Campos personalizados/)).toBeNull();
  });

  it("keeps the settings header and navigation mounted when opening a new model", async () => {
    seat.active.features.push("CONTACTS");
    customFields.listTemplates.mockResolvedValue([]);
    customFields.templatePage.mockResolvedValue({
      items: [],
      meta: { nextCursor: null },
    });
    try {
      renderWithProviders(
        <Routes>
          <Route path={ROUTE_PATHS.settings} element={<SettingsPage />} />
          <Route
            path={ROUTE_PATHS.customFieldTemplate}
            element={<SettingsPage />}
          />
        </Routes>,
        { initialEntries: ["/settings?tab=custom-fields"] },
      );
      const header = screen.getByRole("heading", { name: "Configurações" });
      const nav = navItem(/^Campos personalizados/);
      await userEvent.click(
        await screen.findByRole("link", { name: /Novo modelo/ }),
      );
      expect(await screen.findByLabelText(/^Nome do modelo/)).toBeVisible();
      expect(screen.getByRole("heading", { name: "Configurações" })).toBe(
        header,
      );
      expect(navItem(/^Campos personalizados/)).toBe(nav);
      expect(nav).toHaveAttribute("aria-current", "page");
      await userEvent.click(
        screen.getByRole("link", { name: "Voltar aos modelos" }),
      );
      expect(await screen.findByText("Nenhum modelo ainda")).toBeVisible();
      expect(navItem(/^Campos personalizados/)).toBe(nav);
    } finally {
      seat.active.features.pop();
    }
  });

  it("opens Perfil for an old link to Segurança, or an unknown section", () => {
    renderWithProviders(<SettingsPage />, {
      initialEntries: ["/settings?tab=security"],
    });

    expect(navItem(/^Perfil/)).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("button", { name: "Alterar senha" }),
    ).toBeInTheDocument();
  });
});
