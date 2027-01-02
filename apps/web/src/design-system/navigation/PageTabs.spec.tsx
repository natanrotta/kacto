import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { PageTabs } from "./PageTabs";

function DeviceTabs() {
  const [tab, setTab] = useState("overview");
  const [logs, setLogs] = useState(24);
  return (
    <PageTabs
      ariaLabel="Seções"
      value={tab}
      onChange={setTab}
      items={[
        { value: "overview", label: "Visão geral" },
        { value: "logs", label: "Registros", count: logs },
        {
          value: "webhooks",
          label: "Webhooks",
          hasAlert: true,
          alertLabel: "Um webhook falhou",
        },
      ]}
    >
      <p>Painel {tab}</p>
      <button type="button" onClick={() => setLogs(240)}>
        Carregar
      </button>
    </PageTabs>
  );
}

describe("PageTabs", () => {
  it("keeps the full accessible name and the alert when the caption is shortened", () => {
    renderWithProviders(
      <PageTabs
        value="fields"
        onChange={vi.fn()}
        ariaLabel="Negócio"
        items={[
          {
            value: "fields",
            label: "Campos personalizados",
            shortLabel: "Campos",
            hasAlert: true,
            alertLabel: "Pendência",
          },
        ]}
      />,
    );
    const tab = screen.getByRole("tab", {
      name: /Campos personalizados.*Pendência/,
    });
    expect(tab.querySelector("svg")).toBeNull();
    expect(tab).toContainElement(screen.getByText("Campos"));
    expect(screen.getByText("Campos")).toBeVisible();
  });
  it("is a tab list with the selected tab and its panel", () => {
    renderWithProviders(<DeviceTabs />);

    expect(screen.getByRole("tablist", { name: "Seções" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Visão geral/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Painel overview")).toBeVisible();
  });

  it("shows a count and names the alert dot", () => {
    renderWithProviders(<DeviceTabs />);

    expect(screen.getByRole("tab", { name: /Registros/ })).toHaveTextContent(
      "24",
    );
    expect(
      screen.getByRole("img", { name: "Um webhook falhou" }),
    ).toBeInTheDocument();
  });

  it("switches on click", async () => {
    renderWithProviders(<DeviceTabs />);

    await userEvent.click(screen.getByRole("tab", { name: /Registros/ }));

    expect(screen.getByRole("tab", { name: /Registros/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("Painel logs")).toBeInTheDocument();
    expect(screen.queryByText("Painel overview")).not.toBeInTheDocument();
  });

  it("keeps only the selected tab in the tab order (the arrows move between them)", async () => {
    renderWithProviders(<DeviceTabs />);

    await userEvent.tab();

    expect(screen.getByRole("tab", { name: /Visão geral/ })).toHaveFocus();
    expect(screen.getByRole("tab", { name: /Registros/ })).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });

  it("brings the tab of a link into the strip when it is past its edge", async () => {
    const rect = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        const isTab = this.getAttribute("role") === "tab";
        return new DOMRect(isTab ? 400 : 0, 0, isTab ? 100 : 390, 40);
      });
    renderWithProviders(<DeviceTabs />);
    const strip = screen.getByRole("tablist");
    expect(strip.scrollLeft).toBe(110);
    // A count that comes later pushes it further.
    await userEvent.click(screen.getByRole("button", { name: "Carregar" }));
    expect(strip.scrollLeft).toBe(220);
    rect.mockRestore();
  });
});
