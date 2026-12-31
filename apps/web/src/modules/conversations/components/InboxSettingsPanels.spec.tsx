import { describe, expect, it, vi } from "vitest";
import { motionRuntime } from "@/design-system/motion";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { SectorsPanel } from "./SectorsPanel";
import { SectorChoices } from "./SectorChoices";
import { QuickTextsPanel } from "./QuickTextsPanel";
import { AccountScheduledPanel } from "./AccountScheduledPanel";

const repositories = vi.hoisted(() => ({
  sectors: { list: vi.fn(), save: vi.fn() },
  team: { list: vi.fn() },
  quickTexts: { list: vi.fn() },
  scheduledMessages: { listAccount: vi.fn(), cancel: vi.fn() },
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));

vi.mock("@/modules/auth", async (original) => ({
  ...(await original<typeof import("@/modules/auth")>()),
  useActiveSeat: () => ({ id: "a", role: "ADMIN", features: ["INBOX"] }),
}));
const meta = { nextCursor: null };

describe("Inbox settings panels", () => {
  it("replaces a visible skeleton with rows without rendering both at once", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    motionRuntime.enabled = true;
    try {
      repositories.quickTexts.list.mockImplementationOnce(
        () =>
          new Promise((resolve) =>
            setTimeout(
              () =>
                resolve({
                  items: [
                    {
                      id: "1",
                      title: "Boas-vindas",
                      shortcut: "oi",
                      body: "Olá!",
                    },
                  ],
                  meta,
                }),
              200,
            ),
          ),
      );
      const { container, unmount } = renderWithProviders(<QuickTextsPanel />);
      const advance = async (ms: number) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });
      await advance(150);
      await advance(100);
      expect(
        container.querySelector('[data-cy="table-skeleton"]'),
      ).toBeInTheDocument();
      expect(screen.queryByRole("table")).toBeNull();
      await advance(180);
      expect(container.querySelector('[data-cy="table-skeleton"]')).toBeNull();
      expect(screen.getByRole("table")).toHaveTextContent("Boas-vindas");
      unmount();
    } finally {
      motionRuntime.enabled = false;
      vi.useRealTimers();
    }
  });

  it("shows only counts, filters by a member and loads private names only when editing", async () => {
    const item = {
      id: "s1",
      name: "Comercial",
      color: "blue",
      emoji: "💬",
      memberCount: 2,
    };
    const member = {
      id: "m",
      name: "Bia",
      email: "bia@example.com",
      avatarRef: "",
    };
    repositories.sectors.list.mockImplementation(
      async ({ id, membershipId }) => ({
        items: id
          ? [{ ...item, members: [member] }]
          : membershipId
            ? [item]
            : [item, { ...item, id: "s2", name: "RH", memberCount: 0 }],
        meta,
      }),
    );
    repositories.team.list.mockResolvedValue({
      members: [{ id: member.id, user: { ...member, avatar_ref: "" } }],
      invitations: [],
      next: null,
    });
    renderWithProviders(<SectorsPanel />);
    expect(await screen.findByText("2")).toBeVisible();
    expect(screen.getByText("0")).toBeVisible();
    expect(repositories.team.list).not.toHaveBeenCalled();
    expect(screen.queryByText("Bia")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Pessoas" }));
    await userEvent.click(await screen.findByText("Bia"));
    await screen.findByText("2");
    expect(screen.queryByText("RH")).toBeNull();
    expect(repositories.sectors.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ membershipId: "m" }),
      expect.anything(),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Ações de Comercial" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Editar" }),
    );
    await userEvent.click(await screen.findByRole("tab", { name: /Pessoas/ }));
    expect(await screen.findByText(member.email)).toBeVisible();
    expect(repositories.sectors.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "s1", manage: true }),
      expect.anything(),
    );
  });
  it("supports keyboard selection of a matching sector", async () => {
    repositories.sectors.list.mockResolvedValue({
      items: [{ id: "s", name: "Vendas", color: "blue", emoji: "💬" }],
      meta,
    });
    const choose = vi.fn();
    renderWithProviders(
      <SectorChoices current={undefined} onChoose={choose} />,
    );
    const search = screen.getByRole("textbox");
    await userEvent.type(search, "Vend");
    const option = await screen.findByRole("button", { name: "Vendas" });
    await userEvent.keyboard("{ArrowDown}");
    expect(option).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{Enter}");
    expect(choose).toHaveBeenCalledWith("s");
  });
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

  it("combines a date range with a search on the server and clears the empty result", async () => {
    repositories.scheduledMessages.listAccount.mockImplementation(
      async (_cursor, _signal, filters) => ({
        items: filters.search
          ? []
          : [
              {
                id: "1",
                chatId: "chat",
                chatName: "Ana",
                body: "Olá",
                scheduledAt: "2027-01-01T15:00:00Z",
                status: "SCHEDULED",
                author: { type: "user" },
                channel: "WHATSAPP",
              },
            ],
        meta,
      }),
    );
    renderWithProviders(<AccountScheduledPanel />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Data de envio" }),
    );
    const menu = await screen.findByRole("menu");
    const days = menu.querySelectorAll<HTMLElement>(
      '[data-part="table-cell-trigger"][data-view="day"]:not([data-disabled]):not([data-outside-range])',
    );
    const first = days[1]!.dataset.value;
    const last = days[3]!.dataset.value;
    await userEvent.click(days[1]!);
    expect(repositories.scheduledMessages.listAccount).toHaveBeenCalledWith(
      null,
      expect.anything(),
      { from: first, to: first },
    );
    await userEvent.click(days[3]!);
    await userEvent.keyboard("{Escape}");
    await userEvent.type(screen.getByRole("textbox"), "xyz");
    const empty = await screen.findByText("Nenhum agendamento encontrado");
    expect(repositories.scheduledMessages.listAccount).toHaveBeenLastCalledWith(
      null,
      expect.anything(),
      { from: first, to: last, search: "xyz" },
    );
    await userEvent.click(
      within(empty.closest<HTMLElement>('[data-cy="empty-state"]')!).getByRole(
        "button",
        { name: "Limpar" },
      ),
    );
    expect(await screen.findByText("Ana")).toBeVisible();
    expect(screen.getByRole("button", { name: "Data de envio" })).toBeVisible();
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
