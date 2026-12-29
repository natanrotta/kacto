import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { WIDE_SHELL_QUERY } from "@/shared/constants/layout";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

vi.mock("@/modules/auth/context/useAuth", () => ({
  useAuth: () => ({
    user: { name: "Ana Teste", email: "ana@teste.com" },
    signOut: vi.fn(),
    isSubmitting: false,
    updateProfile: vi.fn(),
  }),
}));

const { AppShell } = await import("./AppShell");

const originalMatchMedia = window.matchMedia;

/** The setup's `matchMedia` matches nothing: a narrow screen. */
function useWideScreen() {
  window.matchMedia = (query: string) =>
    ({
      ...originalMatchMedia(query),
      matches: query === WIDE_SHELL_QUERY,
    }) as MediaQueryList;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function renderShell(path: string, unreadChats = 0) {
  return renderWithProviders(
    <AppShell counts={{ inbox: unreadChats }}>
      <p>page</p>
    </AppShell>,
    { initialEntries: [path] },
  );
}

const DOT = '[data-cy="nav-unread-dot"]';
const COUNT = '[data-cy="nav-count"]';
const nav = () =>
  screen.getByRole("navigation", { name: "Navegação principal" });
const link = (name: RegExp) => within(nav()).getByRole("link", { name });

describe("AppShell on a wide screen", () => {
  it.each(["/devices/abc", "/templates", ROUTE_PATHS.settings])(
    "marks the settings shortcut for %s",
    async (path) => {
      useWideScreen();
      renderShell(path);
      expect(link(/^Configurações$/)).toHaveAttribute("aria-current", "page");
      expect(link(/^Início$/)).not.toHaveAttribute("aria-current");
      expect(link(/^Configurações$/)).toHaveAttribute("href", "/settings");
      expect(
        within(nav()).queryByRole("link", { name: /Dispositivos|Modelos/ }),
      ).toBeNull();
      await userEvent.click(link(/^Contatos$/));
      expect(link(/^Contatos$/)).toHaveAttribute("aria-current", "page");
      expect(link(/^Configurações$/)).not.toHaveAttribute("aria-current");
    },
  );

  it("lists the main areas, settings, marketplace and the account menu", () => {
    useWideScreen();
    renderShell("/inbox");

    expect(
      within(nav())
        .getAllByRole("link")
        .map((item) => item.getAttribute("aria-label")),
    ).toEqual([
      "Início",
      "Conversas",
      "Contatos",
      "Pipeline",
      "E-mail",
      "Ações da IA",
      "Configurações",
      "Marketplace",
    ]);
    expect(screen.getByRole("button", { name: "Sua conta" })).toBeVisible();
    expect(screen.getByText("page")).toBeInTheDocument();
  });

  it("returns home from the cactus without adding a duplicate to arrow navigation", async () => {
    useWideScreen();
    renderShell("/inbox");
    await userEvent.click(
      screen.getByRole("link", { name: /Kacto CRM · Início/ }),
    );
    expect(link(/^Início$/)).toHaveAttribute("aria-current", "page");
  });

  it("moves between the items with the arrows, Home and End", async () => {
    useWideScreen();
    renderShell("/inbox");

    link(/^Conversas$/).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(link(/^Contatos$/)).toHaveFocus();
    await userEvent.keyboard("{End}");
    expect(link(/^Marketplace$/)).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(link(/^Início$/)).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    expect(link(/^Marketplace$/)).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(link(/^Início$/)).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(link(/^Início$/)).toHaveAttribute("aria-current", "page");
  });

  it("shows the unread count on Conversas only while a chat is unread", () => {
    useWideScreen();
    const { rerender } = renderShell("/devices", 3);

    const inbox = link(/^Conversas, 3 conversas não lidas$/);
    expect(inbox.querySelector(COUNT)).toHaveTextContent("3");
    expect(document.querySelectorAll(COUNT)).toHaveLength(1);

    rerender(
      <AppShell counts={{ inbox: 0 }}>
        <p>page</p>
      </AppShell>,
    );
    expect(document.querySelector(COUNT)).not.toBeInTheDocument();
    expect(link(/^Conversas$/)).toBeInTheDocument();
  });

  it("shows a dot for pending AI actions and keeps the pending count in the accessible name", () => {
    useWideScreen();
    const { rerender } = renderWithProviders(
      <AppShell counts={{ aiActions: 3 }}>
        <p>page</p>
      </AppShell>,
      { initialEntries: ["/devices"] },
    );

    const item = link(/^Ações da IA, 3 pedidos esperando você$/);
    expect(item.querySelector(DOT)).toBeInTheDocument();
    expect(item).not.toHaveTextContent("3");
    expect(document.querySelectorAll(DOT)).toHaveLength(1);

    rerender(
      <AppShell counts={{ aiActions: 120 }}>
        <p>page</p>
      </AppShell>,
    );
    expect(
      link(/Ações da IA, 120 pedidos/).querySelector(DOT),
    ).toBeInTheDocument();
    expect(item).not.toHaveTextContent("99+");

    rerender(
      <AppShell counts={{ aiActions: 1 }}>
        <p>page</p>
      </AppShell>,
    );
    expect(link(/^Ações da IA, 1 pedido esperando você$/)).toBeInTheDocument();

    rerender(
      <AppShell counts={{ aiActions: 0 }}>
        <p>page</p>
      </AppShell>,
    );
    expect(document.querySelector(DOT)).not.toBeInTheDocument();
    expect(link(/^Ações da IA$/)).toBeInTheDocument();
  });

  it("is exactly the screen, with one scroll root for the page", () => {
    useWideScreen();
    const { container } = renderShell("/inbox");

    const shell = container.querySelector("[data-app-shell]");
    expect(shell).toHaveAttribute("data-layout", "wide");
    expect(shell).toHaveStyle({ height: "100dvh", overflow: "hidden" });
    expect(screen.getByRole("main")).toHaveAttribute("data-app-scroll");
    expect(screen.getByRole("main")).toHaveStyle({ overflowY: "auto" });
  });
});

describe("AppShell on a narrow screen", () => {
  it("drops the rail for the bottom navigation, with the same items and the account menu", async () => {
    const { container } = renderShell("/templates", 3);

    expect(container.querySelector("[data-app-shell]")).toHaveAttribute(
      "data-layout",
      "narrow",
    );
    expect(
      screen.queryByRole("img", { name: "Kacto CRM" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(link(/^Configurações$/)).toHaveAttribute("aria-current", "page");
    expect(link(/não lidas$/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sua conta" })).toBeVisible();

    link(/^Configurações$/).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(link(/^Marketplace$/)).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(link(/^Ações da IA$/)).toHaveFocus();
  });

  it("shows a pending dot on the bottom navigation too", () => {
    renderWithProviders(
      <AppShell counts={{ aiActions: 2 }}>
        <p>page</p>
      </AppShell>,
      { initialEntries: ["/templates"] },
    );

    expect(
      link(/^Ações da IA, 2 pedidos esperando você$/).querySelector(DOT),
    ).toBeInTheDocument();
  });
});
