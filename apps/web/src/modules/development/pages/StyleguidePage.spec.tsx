import {
  CatalogEditor,
  type CatalogEditorProps,
} from "@/modules/development/catalog/entry";
import { catalog, firstPage } from "@/modules/development/hooks/useCatalog";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/render";
import { BUBBLE_SAMPLES } from "@/modules/development/catalog/bubbleSamples";

const updateProfile = vi.fn();
vi.mock("@/modules/auth/context/useAuth", () => ({
  useAuth: () => ({ user: { id: "viewer" }, updateProfile }),
}));

const { StyleguideGallery, StyleguidePage } = await import("./StyleguidePage");

function section(id: string): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    `[data-cy="styleguide-${id}"]`,
  );
  if (!element) throw new Error(`No styleguide section "${id}"`);
  return element;
}

describe("StyleguideGallery", () => {
  it("demonstrates a partial failure followed by a windowed table", async () => {
    renderWithProviders(<StyleguideGallery />);
    const table = within(section("components")).getByRole("table", {
      name: "Dispositivos",
    });
    const retry = within(table).getByRole("button", {
      name: "Tentar novamente",
    });
    retry.focus();
    await userEvent.keyboard("{Enter}");
    expect(table).toHaveAttribute("aria-rowcount", "154");
    expect(retry).not.toBeInTheDocument();
  });

  it("renders every section", () => {
    renderWithProviders(<StyleguideGallery />);

    for (const id of [
      "typography",
      "colors",
      "shadows",
      "buttons",
      "badges",
      "fields",
      "cards",
      "states",
      "controls",
      "motion",
      "components",
      "agents",
      "overlays",
      "bubbles",
    ]) {
      expect(section(id)).toBeInTheDocument();
    }
  });

  it("lists the chat tokens with the others", () => {
    renderWithProviders(<StyleguideGallery />);

    expect(within(section("colors")).getByText("chat.out")).toBeInTheDocument();
    expect(
      within(section("colors")).getByText("status.warning.fg"),
    ).toBeInTheDocument();
  });

  it("draws the agents' pieces: avatars, the assignee menu, the banner and the menu's pending dot", () => {
    renderWithProviders(<StyleguideGallery />);
    const agents = within(section("agents"));

    for (const name of [
      "Agente 0",
      "Agente 8",
      "Follow-up",
      "Você",
      "Ninguém",
    ]) {
      expect(agents.getByRole("img", { name })).toBeInTheDocument();
    }
    for (const id of ["compact", "field", "busy"]) {
      expect(
        section("agents").querySelector(
          `[data-cy="styleguide-assignee-${id}"]`,
        ),
      ).not.toBeNull();
    }
    expect(agents.getByText("SDR Bot cuida deste negócio")).toBeInTheDocument();
    expect(agents.getByRole("button", { name: "Assumir agora" })).toBeEnabled();
    expect(
      section("agents").querySelectorAll('[data-cy="nav-unread-dot"]'),
    ).toHaveLength(2);
  });

  it("draws every bubble specimen in both themes", () => {
    renderWithProviders(<StyleguideGallery />);

    for (const appearance of ["light", "dark"]) {
      const wall = document.querySelector<HTMLElement>(
        `[data-cy="bubble-wall-${appearance}"]`,
      );
      expect(wall).not.toBeNull();
      const drawn = [...wall!.querySelectorAll("[data-sample]")].map((node) =>
        node.getAttribute("data-sample"),
      );
      expect(drawn).toEqual(BUBBLE_SAMPLES.map((sample) => sample.id));
    }
    expect(screen.getAllByText("GIF").length).toBeGreaterThan(0);
  });

  it("draws the actions of a message (an Instagram comment's too), the picker and the reply chip in both themes", () => {
    renderWithProviders(<StyleguideGallery />);

    for (const appearance of ["light", "dark"]) {
      const wall = document.querySelector<HTMLElement>(
        `[data-cy="actions-wall-${appearance}"]`,
      );
      expect(wall).not.toBeNull();
      // Theirs, ours, and an Instagram comment's (with its own menu items).
      expect(
        within(wall!).getAllByRole("toolbar", { name: "Ações da mensagem" }),
      ).toHaveLength(3);
      expect(
        within(wall!).getByRole("toolbar", { name: "Reações" }),
      ).toBeInTheDocument();
      expect(
        within(wall!).getAllByRole("button", { name: "Cancelar resposta" }),
      ).toHaveLength(2);
    }
  });
});

describe("StyleguidePage", () => {
  it("updates the spacing preview with independent gap and radius tokens", async () => {
    const user = userEvent.setup();
    renderWithProviders(<StyleguidePage />, {
      initialEntries: ["/dev/styleguide/fundamentos/spacing"],
    });
    const gap = screen.getByRole("button", { name: "Espaçamento 1.5" });
    await user.click(gap);
    await user.click(screen.getByRole("button", { name: "Raio xl" }));
    expect(gap).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText('gap={1.5} borderRadius="xl"')).toBeVisible();
  });

  it("keeps language selection and nested label edits local to the example", async () => {
    const user = userEvent.setup();
    renderWithProviders(<StyleguidePage />, {
      initialEntries: ["/dev/styleguide/acoes/controls"],
    });
    await user.click(screen.getByRole("button", { name: "Seletor de idioma" }));
    const trigger = screen.getByRole("button", { name: "Idioma · Português" });
    await user.click(trigger);
    await user.click(
      await screen.findByRole("menuitemradio", { name: /English/ }),
    );
    expect(trigger).toHaveAccessibleName("Idioma · English");
    expect(updateProfile).not.toHaveBeenCalled();
    const label = screen.getByLabelText("languages[1].label");
    await user.clear(label);
    await user.type(label, "Inglês");
    expect(trigger).toHaveAccessibleName("Idioma · Inglês");
    await user.click(trigger);
    expect(
      await screen.findByRole("menuitemradio", { name: /Inglês/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("menuitemradio", { name: /Português/ }),
    ).not.toBeChecked();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Reiniciar exemplo" }));
    await user.click(
      screen.getByRole("button", { name: "Idioma · Português" }),
    );
    expect(
      await screen.findByRole("menuitemradio", { name: /English/ }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("menuitemradio", { name: /Português/ }),
    ).toBeChecked();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("resets edits on a new sample and keeps the comparison examples independent", async () => {
    const user = userEvent.setup();
    renderWithProviders(<StyleguidePage />, { initialEntries: [firstPage] });
    const label = () => screen.getByLabelText("children");
    expect(label()).toHaveValue("Salvar");
    await user.clear(label());
    await user.type(label(), "Enviar");
    expect(screen.getByRole("button", { name: "Enviar" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Secundário" }));
    expect(label()).toHaveValue("Exportar");
    await user.click(screen.getByRole("tab", { name: "Comparar" }));
    expect(screen.queryByLabelText("children")).toBeNull();
    expect(screen.queryByText("Enviar")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Testar Button · props" }),
    );
    expect(label()).toHaveValue("Salvar");
  });
  it("provides editable fields for every example, variation and state", () => {
    function Probe({ fields }: CatalogEditorProps) {
      return <output>{Object.keys(fields).join(",")}</output>;
    }
    const examples = catalog.flatMap((entry) =>
      entry.group === "fundamentos"
        ? []
        : [entry.example, ...entry.variants, ...(entry.states ?? [])].map(
            (item) => ({ key: entry.id + "/" + item.name, item }),
          ),
    );
    expect(new Set(examples.map((e) => e.key)).size).toBe(examples.length);
    const { container } = renderWithProviders(
      <CatalogEditor.Provider value={{ Editor: Probe, outlet: null }}>
        {examples.map(({ key, item }) => (
          <section data-example={key} key={key}>
            {item.render()}
          </section>
        ))}
      </CatalogEditor.Provider>,
    );
    for (const section of container.querySelectorAll("section[data-example]")) {
      expect(
        section.querySelector("output")?.textContent,
        section.getAttribute("data-example") ?? "",
      ).toBeTruthy();
    }
  });
});
