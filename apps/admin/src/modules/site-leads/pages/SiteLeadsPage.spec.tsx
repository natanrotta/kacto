import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSiteLeadDTO, AdminSiteLeadPage } from "@kacto/shared-types";
import { siteLeadsRepository } from "@/modules/site-leads/infrastructure/siteLeadsRepository";
import { renderWithProviders } from "@/test/render";
import { SiteLeadsPage } from "./SiteLeadsPage";

vi.mock("@/modules/site-leads/infrastructure/siteLeadsRepository", () => ({
  siteLeadsRepository: { search: vi.fn() },
}));

const search = vi.mocked(siteLeadsRepository.search);

const lead: AdminSiteLeadDTO = {
  id: "l1",
  name: "Maria Souza",
  email: "maria@example.com",
  phone: "+5511999990000",
  source: "hero",
  utm: { source: "google", campaign: "lancamento" },
  createdAt: "2026-12-30T12:00:00.000Z",
};

function page(items: AdminSiteLeadDTO[], total = items.length, totalPages = 1) {
  return {
    items,
    meta: { mode: "page", page: 1, limit: 20, total, totalPages },
  } as AdminSiteLeadPage;
}

describe("SiteLeadsPage", () => {
  beforeEach(() => {
    search.mockReset();
  });

  it("lists who filled in the site form", async () => {
    search.mockResolvedValue(page([lead]));
    renderWithProviders(<SiteLeadsPage />);

    expect(await screen.findByText("Maria Souza")).toBeInTheDocument();
    expect(screen.getByText("maria@example.com")).toBeInTheDocument();
    expect(screen.getByText("+5511999990000")).toBeInTheDocument();
    expect(screen.getByText("Topo da página")).toBeInTheDocument();
    expect(screen.getByText("google · lancamento")).toBeInTheDocument();
    expect(search.mock.calls[0]?.[0]).toMatchObject({ page: 1 });
    expect(search.mock.calls[0]?.[0]).not.toHaveProperty("search");
  });

  it("shows the empty state before any lead exists", async () => {
    search.mockResolvedValue(page([]));
    renderWithProviders(<SiteLeadsPage />);

    expect(await screen.findByText("Nenhum lead ainda")).toBeInTheDocument();
  });

  it("searches after the typing pauses and goes back to the first page", async () => {
    search.mockResolvedValue(page([lead], 40, 2));
    renderWithProviders(<SiteLeadsPage />);
    await screen.findByText("Maria Souza");

    await userEvent.click(screen.getByRole("button", { name: "Próxima" }));
    await waitFor(() =>
      expect(search.mock.lastCall?.[0]).toMatchObject({ page: 2 }),
    );

    search.mockResolvedValue(page([]));
    await userEvent.type(
      screen.getByRole("textbox", {
        name: "Buscar por nome, e-mail ou telefone",
      }),
      " maria ",
    );

    await waitFor(() =>
      expect(search.mock.lastCall?.[0]).toMatchObject({
        page: 1,
        search: "maria",
      }),
    );
    expect(
      await screen.findByText("Nenhum lead encontrado"),
    ).toBeInTheDocument();
  });

  it("offers a retry when the list fails to load", async () => {
    search
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(page([lead]));
    renderWithProviders(<SiteLeadsPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar novamente" }),
    );
    expect(await screen.findByText("Maria Souza")).toBeInTheDocument();
  });
});
