import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { ConfirmDialog } from "./ConfirmDialog";

it("waits for the text, whatever its case, and forgets it when it closes", async () => {
  const onConfirm = vi.fn();
  const dialog = (isOpen: boolean) => (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={vi.fn()}
      onConfirm={onConfirm}
      confirmLabel="Excluir"
      typeToConfirm="Dados da  Empresa"
    />
  );
  const { rerender } = renderWithProviders(dialog(true));
  const button = await screen.findByRole("button", { name: "Excluir" });
  expect(button).toBeDisabled();
  await userEvent.type(screen.getByRole("textbox"), " dados da empresa ");
  await userEvent.click(button);
  expect(onConfirm).toHaveBeenCalledOnce();
  rerender(dialog(false));
  rerender(dialog(true));
  expect(await screen.findByRole("textbox")).toHaveValue("");
});

it("locks cancellation and Escape until the irreversible operation finishes", async () => {
  const onClose = vi.fn();
  const dialog = (locked: boolean) => (
    <ConfirmDialog
      isOpen
      onConfirm={vi.fn()}
      onClose={onClose}
      isLoading={locked}
      isLocked={locked}
    />
  );
  const { rerender } = renderWithProviders(dialog(true));
  expect(
    await screen.findByRole("button", { name: "Cancelar" }),
  ).toBeDisabled();
  await userEvent.keyboard("{Escape}");
  expect(onClose).not.toHaveBeenCalled();
  rerender(dialog(false));
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(onClose).toHaveBeenCalledOnce();
});
