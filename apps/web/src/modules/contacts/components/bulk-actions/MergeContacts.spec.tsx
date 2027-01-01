import { AppError } from "@/core/errors/AppError";
import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { MergeContacts } from "./MergeContacts";

const mergeContacts = vi.hoisted(() => ({
  preview: vi.fn(),
  confirm: vi.fn(),
}));
vi.mock("../../infrastructure/repositories/contactMerge", () => ({
  mergeContacts,
}));

it("refreshes a conflicted preview and never reloads the merged pair after success", async () => {
  const onDone = vi.fn();
  const plan = {
    heldMessages: 50,
    remainingMessages: 5,
    people: [],
    conflicts: [],
    deals: 0,
    chats: 0,
  };
  mergeContacts.preview
    .mockResolvedValueOnce({ ...plan, revision: "old" })
    .mockResolvedValue({ ...plan, revision: "latest" });
  mergeContacts.confirm
    .mockRejectedValueOnce(new Error("stale"))
    .mockResolvedValue(undefined);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  renderWithProviders(
    <MergeContacts ids={["a", "b"]} busy={false} onDone={onDone} />,
    { queryClient },
  );
  const confirm = async () => {
    await userEvent.click(screen.getByRole("button", { name: "Mesclar" }));
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(await dialog.findByRole("textbox"), "MESCLAR");
    expect(dialog.getByText(/Restantes após a mescla · 5/)).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Mesclar" }));
  };
  await confirm();
  await screen.findByText(/Os dados podem ter mudado/);
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await confirm();
  await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  expect(onDone.mock.invocationCallOrder[0]).toBeLessThan(
    invalidate.mock.invocationCallOrder[0]!,
  );
  expect(mergeContacts.preview).toHaveBeenCalledTimes(2);
  expect(mergeContacts.confirm.mock.calls[1]?.[0]).toMatchObject({
    revision: "latest",
  });
});

it("explains the service block and counts the conversations and deliveries before confirming", async () => {
  mergeContacts.preview
    .mockRejectedValueOnce(
      new AppError("blocked", "CONFLICT", 409, { reason: "openChats" }),
    )
    .mockResolvedValueOnce({
      people: [],
      conflicts: [],
      deals: 0,
      chats: 2,
      joinedChats: 1,
      heldMessages: 2,
    });
  renderWithProviders(
    <MergeContacts ids={["b", "c"]} busy={false} onDone={vi.fn()} />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Mesclar" }));
  await screen.findByText(/Encerre os dois atendimentos/);
  expect(screen.queryByRole("textbox")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  await userEvent.click(screen.getByRole("button", { name: "Mesclar" }));
  await screen.findByText(/Pares de conversas no mesmo dispositivo · 1/);
  await screen.findByText(/identificação · 2/);
});
