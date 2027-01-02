import { expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { FieldFilterButton } from "./FieldFilterButton";

vi.mock("@/core/di/repositories", () => ({
  repositories: { customFields: { listTemplates: async () => [] } },
}));

it("clears the active conditions only after applying the empty draft", async () => {
  const onChange = vi.fn();
  renderWithProviders(
    <FieldFilterButton
      kind="contact"
      value={{
        match: "any",
        timeZone: "UTC",
        conditions: [
          {
            kind: "contact",
            field: "name",
            operator: "contains",
            value: "Ana",
          },
        ],
      }}
      onChange={onChange}
    />,
  );
  const open = async () => {
    await userEvent.click(
      screen.getByRole("button", { name: /Filtros avançados/ }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByDisplayValue("Ana")).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Limpar tudo" }));
    expect(dialog.queryByDisplayValue("Ana")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    return dialog;
  };
  await open();
  await userEvent.keyboard("{Escape}");
  const draft = await open();
  await userEvent.click(draft.getByRole("button", { name: "Aplicar filtros" }));
  expect(onChange).toHaveBeenCalledWith(undefined);
});
