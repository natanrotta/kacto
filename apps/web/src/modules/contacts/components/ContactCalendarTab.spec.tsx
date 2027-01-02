import type { CalendarEventDTO } from "@kacto/shared-types";
import { QueryClient } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { ContactCalendarTab } from "./ContactCalendarTab";

const list = vi.hoisted(() => vi.fn());
vi.mock("@/core/di/repositories", () => ({
  repositories: { calendar: { list } },
}));

const event: CalendarEventDTO = {
  id: "e1",
  title: "Revisar proposta",
  contactId: "c1",
  contactName: "Lia",
  userId: "u1",
  userName: "Joana",
  status: "confirmed",
  day: "2028-02-29",
  start: "23:30",
  duration: 30,
  color: "teal",
  editable: true,
  invited: true,
  hasEmail: true,
  version: 1,
};

it("lists read-only cards and keeps them when retrying the next page", async () => {
  list
    .mockResolvedValueOnce({ events: [event], nextCursor: "page-2" })
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({
      events: [
        {
          ...event,
          id: "e2",
          title: "Retorno",
          userId: null,
          userName: null,
          status: "no_show",
        },
      ],
      nextCursor: null,
    });
  renderWithProviders(<ContactCalendarTab contactId="c1" />);
  const title = await screen.findByText("Revisar proposta");
  const card = title.closest("li")!;
  expect(card).toHaveTextContent("Joana");
  expect(card).toHaveTextContent("Confirmado");
  expect(card).toHaveTextContent(/29.*2028 · 23:30 – 24:00/);
  expect(within(card).queryByRole("button")).toBeNull();
  expect(within(card).queryByRole("link")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Carregar mais" }));
  const retry = await screen.findByRole("button", { name: "Tentar novamente" });
  expect(title).toBeVisible();
  await userEvent.click(retry);
  expect(await screen.findByText("Retorno")).toBeVisible();
  expect(screen.getByText("Conta")).toBeVisible();
  expect(screen.getByText("Não compareceu")).toBeVisible();
  expect(list).toHaveBeenLastCalledWith(
    { contactId: "c1", cursor: "page-2" },
    expect.anything(),
  );
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

it("cancels a pending request when switching contacts and never shows the old cards", async () => {
  list
    .mockResolvedValueOnce({ events: [event], nextCursor: null })
    .mockImplementationOnce(() => new Promise(() => {}));
  const { rerender, unmount } = renderWithProviders(
    <ContactCalendarTab contactId="c1" />,
  );
  expect(await screen.findByText(event.title)).toBeVisible();
  rerender(<ContactCalendarTab contactId="c2" />);
  expect(screen.queryByText(event.title)).toBeNull();
  const [params, signal] = list.mock.calls[list.mock.calls.length - 1]!;
  expect(params.contactId).toBe("c2");
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});

it.each([true, false])(
  "reports a failed refresh with cached events present: %s",
  async (hasEvents) => {
    list
      .mockResolvedValueOnce({
        events: hasEvents ? [event] : [],
        nextCursor: null,
      })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        events: [{ ...event, title: "Nova visita" }],
        nextCursor: null,
      });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = renderWithProviders(
      <ContactCalendarTab contactId="c1" />,
      { queryClient },
    );
    expect(
      await screen.findByText(hasEvents ? event.title : "Nenhum evento ainda"),
    ).toBeVisible();
    rerender(<></>);
    rerender(<ContactCalendarTab contactId="c1" />);
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    expect(screen.queryByText("Nenhum evento ainda")).toBeNull();
    if (hasEvents) expect(screen.getByText(event.title)).toBeVisible();
    await userEvent.click(retry);
    expect(await screen.findByText("Nova visita")).toBeVisible();
    expect(screen.queryByText(event.title)).toBeNull();
    queryClient.clear();
  },
);
