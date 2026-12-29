import { useState } from "react";
import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { chooseOption, openSelect } from "@/test/chooseOption";
import { SelectField } from "./SelectField";

it("distinguishes an empty filter from a placeholder and supports the keyboard", async () => {
  const change = vi.fn();
  function Filter() {
    const [value, setValue] = useState("");
    return (
      <SelectField
        label="Origem"
        value={value}
        onChange={(next) => {
          setValue(next);
          change(next);
        }}
        options={[
          { value: "", label: "Todas" },
          { value: "a", label: "Site" },
        ]}
      />
    );
  }
  renderWithProviders(<Filter />);
  const trigger = screen.getByRole("combobox", { name: "Origem" });
  expect(trigger).toHaveTextContent("Todas");
  const list = await openSelect(trigger);
  expect(list.getByRole("option", { name: "Todas" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await userEvent.keyboard("{ArrowDown}{Enter}");
  expect(trigger).toHaveTextContent("Site");
  await chooseOption(trigger, "Todas");
  expect(trigger).toHaveTextContent("Todas");
  expect(change.mock.calls).toEqual([["a"], [""]]);
});

it("shows the placeholder without adding it to the list of choices", async () => {
  renderWithProviders(
    <SelectField
      aria-label="Origem"
      value=""
      placeholder="Escolha uma origem"
      options={[{ value: "a", label: "Site" }]}
      onChange={vi.fn()}
    />,
  );
  const trigger = screen.getByRole("combobox", { name: "Origem" });
  expect(trigger).toHaveTextContent("Escolha uma origem");
  const list = await openSelect(trigger);
  expect(list.getAllByRole("option")).toHaveLength(1);
  expect(list.getByRole("option", { name: "Site" })).toHaveAttribute(
    "aria-selected",
    "false",
  );
});
