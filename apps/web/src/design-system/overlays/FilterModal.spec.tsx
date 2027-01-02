import { expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { FilterModal } from "./FilterModal";

it("keeps clearing, cancelling and applying separate actions", async () => {
  const clear = vi.fn(),
    apply = vi.fn(),
    close = vi.fn();
  renderWithProviders(
    <FilterModal
      title="Filtros"
      isOpen
      onPrimaryAction={apply}
      onClose={close}
      onClear={clear}
    >
      <p>Critérios</p>
    </FilterModal>,
  );
  const ui = within(await screen.findByRole("dialog", { name: "Filtros" }));
  await userEvent.click(ui.getByRole("button", { name: "Limpar" }));
  expect(clear).toHaveBeenCalledOnce();
  expect(apply).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  await userEvent.click(ui.getByRole("button", { name: "Aplicar filtros" }));
  expect(apply).toHaveBeenCalledOnce();
  await userEvent.click(ui.getByRole("button", { name: "Cancelar" }));
  expect(close).toHaveBeenCalledOnce();
  expect(apply).toHaveBeenCalledOnce();
});
