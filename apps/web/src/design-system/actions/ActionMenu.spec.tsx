import { mockFloatingLayout } from "@/test/mockFloatingLayout";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { ActionMenu } from "./ActionMenu";

const items = (onDelete = vi.fn()) => [
  { label: "Editar", onClick: vi.fn() },
  { label: "Excluir", onClick: onDelete, isDanger: true },
];

const openMenu = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name }));
  return screen.findByRole("menu");
};

describe("ActionMenu", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it("keeps actions in the dialog's focus scope when requested", async () => {
    mockFloatingLayout();
    renderWithProviders(
      <div role="dialog" aria-label="Etiquetas">
        <ActionMenu
          items={items()}
          triggerLabel="Ações de VIP"
          portalled={false}
        />
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "Ações de VIP" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    expect(screen.getByRole("dialog")).toContainElement(menu);
    await vi.waitFor(() => expect(menu).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ações de VIP" }),
      ).toHaveFocus(),
    );
  });

  it("is named by the caller and runs the chosen item", async () => {
    const onDelete = vi.fn();
    renderWithProviders(
      <ActionMenu items={items(onDelete)} triggerLabel="Ações de Vendas" />,
    );
    await openMenu("Ações de Vendas");
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it.each(["top-end", "bottom-end"] as const)(
    "opens on the side it is given (%s), without flipping",
    async (placement) => {
      renderWithProviders(<ActionMenu items={items()} placement={placement} />);
      const menu = await openMenu("Ações");
      expect(menu).toHaveAttribute("data-placement", placement);
    },
  );
});
