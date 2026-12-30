import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { QuickTextsPanel } from "./QuickTextsPanel";
import { AccountScheduledPanel } from "./AccountScheduledPanel";

const repositories = vi.hoisted(() => ({
  quickTexts: { list: vi.fn() },
  scheduledMessages: { listAccount: vi.fn(), cancel: vi.fn() },
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));

const meta = { nextCursor: null };

describe("Inbox settings panels", () => {
  it("offers creation without an unused search field when there are no shortcuts", async () => {
    repositories.quickTexts.list.mockResolvedValue({ items: [], meta });
    renderWithProviders(<QuickTextsPanel />);
    expect(await screen.findByText("Nenhum texto rápido ainda")).toBeVisible();
    expect(screen.getByText(/Crie um atalho/)).toBeVisible();
    expect(screen.queryByRole("search")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));
    expect(
      await screen.findByRole("dialog", { name: "Novo texto rápido" }),
    ).toBeVisible();
  });

  it("allows a search with no matches to be cleared and restores the row actions", async () => {
    repositories.quickTexts.list.mockImplementation(async (term: string) => ({
      items: term
        ? []
        : [{ id: "1", title: "Boas-vindas", shortcut: "oi", body: "Olá!" }],
      meta,
    }));
    renderWithProviders(<QuickTextsPanel />);
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "xyz");
    const title = await screen.findByText("Nenhum texto encontrado.");
    expect(input).toHaveValue("xyz");
    const empty = title.closest<HTMLElement>('[data-cy="empty-state"]')!;
    await userEvent.click(
      within(empty).getByRole("button", { name: "Limpar" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Ações de Boas-vindas" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Editar" }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Boas-vindas");
    expect(
      within(dialog).getByRole("button", { name: "Excluir" }),
    ).toBeEnabled();
  });

  it("explains where to schedule a first message", async () => {
    repositories.scheduledMessages.listAccount.mockResolvedValue({
      items: [],
      meta,
    });
    renderWithProviders(<AccountScheduledPanel />);
    expect(await screen.findByText("Nenhuma mensagem agendada")).toBeVisible();
    expect(screen.getByText(/clique no relógio/)).toBeVisible();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it.each([
    ["user", "SCHEDULED", "Editar"],
    ["user", "FAILED", "Reagendar"],
    ["agent", "SCHEDULED", null],
  ])(
    "keeps %s %s actions separate from opening a chat",
    async (type, status, edit) => {
      repositories.scheduledMessages.listAccount.mockResolvedValue({
        items: [
          {
            id: "1",
            chatId: "c",
            chatName: "Ana",
            deviceName: "Vendas",
            channel: "WHATSAPP",
            scheduledAt: "2027-01-01T15:00:00Z",
            status,
            body: "Olá!",
            author: { type, id: "a", name: "Maria" },
          },
        ],
        meta,
      });
      const open = vi.fn();
      renderWithProviders(<AccountScheduledPanel onOpen={open} />);
      await userEvent.click(
        await screen.findByRole("button", { name: "Ações de Ana" }),
      );
      const menu = await screen.findByRole("menu");
      expect(
        within(menu)
          .getAllByRole("menuitem")
          .map((item) => item.textContent),
      ).toEqual(edit ? [edit, "Cancelar"] : ["Cancelar"]);
      await userEvent.click(
        within(menu).getByRole("menuitem", { name: "Cancelar" }),
      );
      const dialog = await screen.findByRole("alertdialog");
      expect(
        within(dialog).getByRole("button", { name: "Voltar" }),
      ).toBeVisible();
      expect(
        within(dialog).getByRole("button", { name: "Confirmar" }),
      ).toBeEnabled();
      expect(open).not.toHaveBeenCalled();
      expect(repositories.scheduledMessages.cancel).not.toHaveBeenCalled();
    },
  );
});
