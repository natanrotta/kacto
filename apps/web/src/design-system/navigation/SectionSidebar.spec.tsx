import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FiUser } from "@/design-system/foundations/icons";
import { renderWithProviders } from "@/test/render";
import { SectionSidebar } from "./SectionSidebar";

const items = ["Perfil", "Agenda", "Dispositivos"].map((value) => ({
  value,
  label: value,
  hint: "",
  icon: FiUser,
}));
const grouping = {
  collapseLabel: "Recolher todos",
  groups: [
    {
      id: "account",
      label: "Conta",
      icon: FiUser,
      values: ["Perfil", "Agenda"],
    },
    {
      id: "support",
      label: "Atendimento",
      icon: FiUser,
      values: ["Dispositivos"],
    },
    { id: "empty", label: "Sem acesso", icon: FiUser, values: ["Equipe"] },
  ],
};
const button = (name: string) => screen.getByRole("button", { name });

describe("SectionSidebar", () => {
  it("opens groups independently, preserves focus and keeps collapsed items out of keyboard navigation", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <SectionSidebar
        dataCy="example"
        label="Seções"
        value="Agenda"
        items={items}
        grouping={grouping}
        onChange={onChange}
      />,
    );
    expect(button("Agenda")).toHaveAttribute("aria-current", "page");
    expect(button("Atendimento")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Sem acesso" })).toBeNull();
    button("Atendimento").focus();
    await user.keyboard("{Enter}");
    expect(button("Atendimento")).toHaveFocus();
    expect(button("Conta")).toHaveAttribute("aria-expanded", "true");
    expect(button("Dispositivos")).toBeVisible();
    await user.click(button("Recolher todos"));
    expect(button("Recolher todos")).toHaveFocus();
    expect(button("Atendimento")).toHaveAttribute("aria-expanded", "false");
    expect(button("Conta")).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryAllByRole("list")).toHaveLength(0);
    const id = button("Conta").getAttribute("aria-controls")!;
    expect(document.getElementById(id)).toHaveAttribute("inert");
    expect(onChange).not.toHaveBeenCalled();
    button("Conta").focus();
    await user.keyboard(" ");
    await user.click(button("Perfil"));
    expect(onChange).toHaveBeenCalledWith("Perfil");
  });

  it("keeps the flat list for ungrouped menus", () => {
    renderWithProviders(
      <SectionSidebar
        dataCy="plain"
        label="Seções"
        value="Agenda"
        items={items}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(button("Agenda")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "Recolher todos" })).toBeNull();
  });
});
