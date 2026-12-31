import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PlatformFeature, TrashItemDTO } from "@kacto/shared-types";
import { onlineManager } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { AppError } from "@/core/errors/AppError";
import { dayOf, dayRangeOf } from "@/shared/utils/date/dayRange";
import { renderWithProviders } from "@/test/render";
import { TrashPanel } from "./TrashPanel";

const trash = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  restore: vi.fn(),
}));
vi.mock("../infrastructure/repositories/trash", () => ({ trash }));
const toaster = vi.hoisted(() => ({ create: vi.fn(), isVisible: () => false }));
vi.mock("@/design-system/primitives/toaster", () => ({
  toaster,
  Toaster: () => null,
}));

const openTeam = vi.fn();
const ana: TrashItemDTO = {
  entity: "contact",
  id: "a",
  label: "Ana",
  generation: "delete-a",
  version: "5",
  deletedAt: "2026-03-01T12:00:00Z",
  expiresAt: "2026-03-31T12:00:00Z",
  conflict: null,
};
const bia = { ...ana, id: "b", generation: "delete-b", label: "Bia" };
const blocked = {
  ...ana,
  id: "c",
  label: "Carla",
  conflict: "destination" as const,
};
const list = (...items: TrashItemDTO[]) => ({ items, next: null });
function renderPanel(features: PlatformFeature[] = ["CONTACTS"]) {
  return renderWithProviders(
    <TrashPanel openTeam={openTeam} scope="account-a" features={features} />,
  );
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const box = (name: string | RegExp) => screen.getByRole("checkbox", { name });
async function selectAll() {
  const check = await screen.findByRole("checkbox", {
    name: /Selecionar todos/,
  });
  check.focus();
  await userEvent.keyboard(" ");
}
async function openRow(label: string) {
  await userEvent.click(
    await screen.findByRole("button", { name: "Ações de " + label }),
  );
  return screen.findByRole("menuitem", { name: "Restaurar" });
}
async function restoreButton() {
  const dialog = await screen.findByRole("dialog");
  return within(dialog).getByRole("button", { name: "Restaurar" });
}

beforeEach(() => {
  vi.resetAllMocks();
  trash.list.mockResolvedValue(list(ana, bia, blocked));
  trash.preview.mockResolvedValue([]);
  trash.restore.mockResolvedValue(undefined);
});

describe("TrashPanel", () => {
  it("offers only permitted types, clears selection on change and routes former members to the team", async () => {
    renderPanel();
    await selectAll();
    expect(button("Restaurar (2)")).toBeEnabled();
    expect(screen.queryByRole("tab")).toBeNull();
    await userEvent.click(button("Tipo de item: Contatos"));
    expect(
      screen.queryByRole("menuitemradio", { name: "Negócios" }),
    ).toBeNull();
    trash.list.mockResolvedValue(list({ ...ana, entity: "member" }));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Membros" }),
    );
    expect(await screen.findByText(/O acesso foi revogado/)).toBeVisible();
    expect(trash.list).toHaveBeenLastCalledWith(
      { entity: "member" },
      expect.any(AbortSignal),
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Restaurar/ })).toBeNull();
    await userEvent.click(button("Ações de Ana"));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Abrir equipe" }),
    );
    expect(openTeam).toHaveBeenCalledOnce();
    expect(trash.restore).not.toHaveBeenCalled();
  });

  it("clears the floating selection on search and scopes pagination to the term", async () => {
    renderPanel();
    await selectAll();
    const region = screen.getByRole("region", {
      name: "Ações da seleção na lixeira",
    });
    expect(
      within(region).getByRole("button", { name: "Restaurar (2)" }),
    ).toBeEnabled();
    const input = screen.getByRole("textbox", { name: "Buscar na lixeira" });
    trash.list
      .mockResolvedValueOnce({ items: [ana], next: "cursor-match" })
      .mockResolvedValue(list(bia));
    await userEvent.type(input, " Ana ");
    expect(region).not.toBeInTheDocument();
    await userEvent.click(
      await screen.findByRole("button", { name: /Carregar mais/ }),
    );
    await screen.findByText("Bia");
    expect(trash.list).toHaveBeenLastCalledWith(
      { entity: "contact", search: "Ana", cursor: "cursor-match" },
      expect.any(AbortSignal),
    );
    expect(box("Selecionar Ana")).not.toBeChecked();
    trash.list.mockResolvedValueOnce(list());
    await userEvent.type(input, "Silva");
    await screen.findByText("Nenhum item encontrado");
    await userEvent.click(
      within(
        screen.getByText("Nenhum item encontrado").parentElement!,
      ).getByRole("button", { name: "Limpar" }),
    );
    await waitFor(() => expect(input).toHaveValue(""));
    expect(trash.list).toHaveBeenLastCalledWith(
      { entity: "contact" },
      expect.any(AbortSignal),
    );
  });

  it("keeps matching-scope rows inert during a refresh and drops them when the type changes", async () => {
    let resolve!: (page: ReturnType<typeof list>) => void;
    const pending = () =>
      new Promise<ReturnType<typeof list>>((done) => {
        resolve = done;
      });
    renderPanel();
    await screen.findByText("Ana");
    trash.list.mockImplementationOnce(pending);
    const search = screen.getByRole("textbox", { name: "Buscar na lixeira" });
    await userEvent.type(search, "Bia");
    await waitFor(() => expect(trash.list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Ana")).toBeVisible();
    expect(box("Selecionar Ana")).toBeDisabled();
    expect(box(/Selecionar todos/)).toBeDisabled();
    expect(button("Ações de Ana")).toBeDisabled();
    expect(search).toBeEnabled();
    resolve(list(bia));
    await waitFor(() => expect(box("Selecionar Bia")).toBeEnabled());
    expect(screen.queryByText("Ana")).toBeNull();

    trash.list.mockImplementationOnce(pending);
    await userEvent.click(button("Tipo de item: Contatos"));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Membros" }),
    );
    await waitFor(() => expect(trash.list).toHaveBeenCalledTimes(3));
    expect(screen.queryByText("Bia")).toBeNull();
    resolve(list());
    await screen.findByText("Nenhum item encontrado");
    trash.list.mockImplementationOnce(pending);
    await userEvent.clear(search);
    await waitFor(() => expect(trash.list).toHaveBeenCalledTimes(4));
    expect(screen.queryByText("Nenhum item desse tipo na lixeira")).toBeNull();
    resolve(list());
    await screen.findByText("Nenhum item desse tipo na lixeira");
  });

  it("combines the text, type and local inclusive days without carrying a selection", async () => {
    renderPanel();
    const search = screen.getByRole("textbox", { name: "Buscar na lixeira" });
    await userEvent.type(search, "Ana");
    await waitFor(() =>
      expect(trash.list).toHaveBeenLastCalledWith(
        { entity: "contact", search: "Ana" },
        expect.any(AbortSignal),
      ),
    );
    await selectAll();
    await userEvent.click(button("Excluído em"));
    const calendar = await screen.findByRole("menu");
    const dayCell = (day: number) =>
      within(calendar)
        .getAllByText(String(day))
        .find((cell) => !cell.closest("[data-outside-range]")) as HTMLElement;
    const today = new Date();
    const last = dayOf(today);
    const first = last.slice(0, 8) + "01";
    await userEvent.click(dayCell(1));
    await waitFor(() =>
      expect(trash.list).toHaveBeenLastCalledWith(
        { entity: "contact", search: "Ana", ...dayRangeOf(first, first) },
        expect.any(AbortSignal),
      ),
    );
    expect(
      screen.queryByRole("region", { name: "Ações da seleção na lixeira" }),
    ).toBeNull();
    await userEvent.click(dayCell(today.getDate()));
    const range = dayRangeOf(first, last);
    await waitFor(() =>
      expect(trash.list).toHaveBeenLastCalledWith(
        { entity: "contact", search: "Ana", ...range },
        expect.any(AbortSignal),
      ),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    trash.list.mockResolvedValue(list({ ...ana, entity: "member" }));
    await userEvent.click(button("Tipo de item: Contatos"));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Membros" }),
    );
    await waitFor(() =>
      expect(trash.list).toHaveBeenLastCalledWith(
        { entity: "member", search: "Ana", ...range },
        expect.any(AbortSignal),
      ),
    );
  });

  it("shows an empty state for the current type and retries a failed first page", async () => {
    trash.list.mockRejectedValueOnce(new Error()).mockResolvedValue(list());
    renderPanel();
    await userEvent.click(
      await screen.findByRole("button", { name: "Atualizar" }),
    );
    expect(
      await screen.findByText("Nenhum item desse tipo na lixeira"),
    ).toBeVisible();
    expect(button("Tipo de item: Contatos")).toBeEnabled();
  });

  it("retains the table on a page error and stops on a repeated cursor", async () => {
    trash.list
      .mockResolvedValueOnce({ items: [ana], next: "cursor-a" })
      .mockRejectedValueOnce(new Error())
      .mockResolvedValue({ items: [bia], next: "cursor-a" });
    renderPanel();
    await screen.findByText("Ana");
    await userEvent.click(button(/Carregar mais/));
    const retry = await screen.findByRole("button", {
      name: "Tentar novamente",
    });
    expect(screen.getByText("Ana")).toBeVisible();
    await userEvent.click(retry);
    expect(await screen.findByText("Bia")).toBeVisible();
    expect(trash.list).toHaveBeenLastCalledWith(
      { entity: "contact", cursor: "cursor-a" },
      expect.any(AbortSignal),
    );
    expect(screen.queryByRole("button", { name: /Carregar mais/ })).toBeNull();
  });

  it("requires a new name for duplicates and keeps them out of bulk selection", async () => {
    trash.list.mockResolvedValue(
      list({ ...ana, entity: "tag", conflict: "duplicate" }),
    );
    renderPanel(["TAGS"]);
    await userEvent.click(button("Tipo de item: Membros"));
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Etiquetas" }),
    );
    await userEvent.click(await openRow("Ana"));
    const restore = await restoreButton();
    expect(restore).toBeDisabled();
    await userEvent.type(
      screen.getByRole("textbox", { name: /Novo nome/ }),
      "  VIP ",
    );
    await waitFor(() => expect(restore).toBeEnabled());
    await userEvent.click(restore);
    await waitFor(() =>
      expect(trash.restore).toHaveBeenCalledWith(
        {
          target: {
            entity: "tag",
            id: "a",
            generation: "delete-a",
            version: "5",
          },
          dependents: [],
          name: "VIP",
        },
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(box(/Selecionar todos/)).toBeDisabled();
    expect(box("Selecionar Ana")).toBeDisabled();
  });

  it("keeps the menu visible and a blocked restore disabled", async () => {
    renderPanel();
    expect(await openRow("Carla")).toHaveAttribute("aria-disabled", "true");
    expect(trash.preview).not.toHaveBeenCalled();
  });

  it("sends only checked dependents for an individual restore", async () => {
    trash.preview.mockResolvedValue([
      { ...bia, entity: "chat" },
      { ...blocked, entity: "deal" },
    ]);
    renderPanel();
    await userEvent.click(await openRow("Ana"));
    const chat = await screen.findByRole("checkbox", {
      name: /Conversas · Bia/,
    });
    expect(chat).toBeChecked();
    expect(box(/Negócios · Carla/)).toBeDisabled();
    await userEvent.click(chat);
    await userEvent.click(await restoreButton());
    await waitFor(() =>
      expect(trash.restore).toHaveBeenCalledWith(
        {
          target: {
            entity: "contact",
            id: "a",
            generation: "delete-a",
            version: "5",
          },
          dependents: [],
        },
        expect.any(AbortSignal),
      ),
    );
  });

  it("does not submit a failed preview or replay a failed restore", async () => {
    trash.preview.mockRejectedValueOnce(new Error());
    trash.restore.mockRejectedValueOnce(
      new AppError("Conflict", "CONFLICT", 409),
    );
    renderPanel();
    await userEvent.click(await openRow("Ana"));
    await screen.findByText(/Confira o acesso/);
    expect(await restoreButton()).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await openRow("Ana"));
    const confirm = await restoreButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    await screen.findByText(/Confira o acesso/);
    expect(confirm).toBeDisabled();
    expect(trash.restore).toHaveBeenCalledOnce();
  });

  it("confirms only eligible loaded rows, retains failures and refreshes once", async () => {
    trash.restore.mockRejectedValueOnce(
      new AppError("Conflict", "CONFLICT", 409),
    );
    renderPanel();
    await selectAll();
    expect(box("Selecionar Carla")).toBeDisabled();
    await userEvent.click(button("Limpar seleção"));
    expect(box("Selecionar Ana")).not.toBeChecked();
    await selectAll();
    await userEvent.click(button("Restaurar (2)"));
    const modal = within(await screen.findByRole("dialog"));
    expect(modal.queryByText("Carla")).toBeNull();
    expect(trash.preview).not.toHaveBeenCalled();
    expect(trash.restore).not.toHaveBeenCalled();
    await userEvent.click(await restoreButton());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trash.list).toHaveBeenCalledTimes(2);
    expect(trash.restore.mock.calls.map(([request]) => request)).toEqual([
      {
        target: {
          entity: "contact",
          id: "a",
          generation: "delete-a",
          version: "5",
        },
        dependents: [],
      },
      {
        target: {
          entity: "contact",
          id: "b",
          generation: "delete-b",
          version: "5",
        },
        dependents: [],
      },
    ]);
    expect(box("Selecionar Ana")).toBeChecked();
    expect(box("Selecionar Bia")).not.toBeChecked();
    expect(box(/Selecionar todos/)).toBePartiallyChecked();
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "warning",
        title: expect.stringContaining("1 de 2"),
      }),
    );
    trash.preview.mockResolvedValue([{ ...bia, entity: "chat" }]);
    await userEvent.click(button("Restaurar (1)"));
    expect(
      await screen.findByRole("dialog", { name: "Restaurar 1 item?" }),
    ).toBeVisible();
    await userEvent.click(await restoreButton());
    await waitFor(() => expect(trash.restore).toHaveBeenCalledTimes(3));
    expect(trash.preview).not.toHaveBeenCalled();
    expect(trash.restore.mock.calls[2][0]).toMatchObject({
      target: { id: "a" },
      dependents: [],
    });
  });

  it("stops when access is revoked and keeps the outstanding selection", async () => {
    trash.restore.mockRejectedValueOnce(
      new AppError("Denied", "FORBIDDEN", 403),
    );
    renderPanel();
    await selectAll();
    await userEvent.click(button("Restaurar (2)"));
    await userEvent.click(await restoreButton());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trash.restore).toHaveBeenCalledOnce();
    expect(box(/Selecionar todos/)).toBeChecked();
  });

  it("reports an offline submission without waiting for a reconnect", async () => {
    trash.restore.mockRejectedValueOnce(
      new AppError("Offline", "NETWORK_ERROR", 0),
    );
    renderPanel();
    await userEvent.click(await openRow("Ana"));
    const confirm = await restoreButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    try {
      onlineManager.setOnline(false);
      await userEvent.click(confirm);
      await screen.findByText(/Confira o acesso/);
      expect(button("Cancelar")).toBeEnabled();
      expect(trash.restore).toHaveBeenCalledOnce();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it.each([
    [
      "scheduled_message",
      "Mensagens agendadas",
      queryKeys.conversations.scheduled("chat"),
    ],
    ["chat_note", "Notas do chat", queryKeys.conversations.messages("chat")],
  ] as const)(
    "refreshes chat data after restoring a %s",
    async (entity, label, key) => {
      const { queryClient } = renderPanel([
        "CONTACTS",
        "SCHEDULED_MESSAGES",
        "INBOX",
      ]);
      queryClient.setQueryDefaults(key, { gcTime: Infinity });
      queryClient.setQueryData(key, []);
      await userEvent.click(button("Tipo de item: Contatos"));
      trash.list.mockResolvedValue(list({ ...ana, entity }));
      await userEvent.click(
        await screen.findByRole("menuitemradio", { name: label }),
      );
      await selectAll();
      await userEvent.click(button("Restaurar (1)"));
      await userEvent.click(await restoreButton());
      await waitFor(() =>
        expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true),
      );
    },
  );

  it("locks a pending batch and cancels remaining requests on account change", async () => {
    let finish!: () => void;
    trash.restore.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = renderPanel();
    await selectAll();
    await userEvent.click(button("Restaurar (2)"));
    await userEvent.click(await restoreButton());
    await screen.findByText("Processando 0 de 2");
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeVisible();
    const signal = trash.restore.mock.calls[0][1] as AbortSignal;
    unmount();
    expect(signal.aborted).toBe(true);
    finish();
    await waitFor(() => expect(trash.restore).toHaveBeenCalledOnce());
  });
});
