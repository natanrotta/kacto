import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/render";
import { CalendarEditor } from "./CalendarEditor";

const repositories = vi.hoisted(() => ({
  calendar: {
    settings: vi.fn(),
    members: vi.fn(),
    availability: vi.fn(),
    check: vi.fn(),
    save: vi.fn(),
  },
  contacts: { get: vi.fn() },
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));
const active = vi.hoisted(() => ({ role: "USER" }));
vi.mock("@/modules/auth", () => ({
  useAuth: () => ({ user: { id: "u", active } }),
}));
const event = {
  id: "e",
  title: "Alinhamento",
  userId: null,
  userName: null,
  contactName: null,
  status: "scheduled" as const,
  day: "2034-01-01",
  start: "08:00",
  duration: 30,
  hasEmail: false,
  editable: false,
  invited: false,
  version: 1,
};
describe("calendar editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    active.role = "USER";
    repositories.calendar.settings.mockResolvedValue({
      account: { duration: 45, windows: [] },
      personal: null,
    });
    repositories.calendar.check.mockResolvedValue({
      occupied: false,
      contactBusy: false,
    });
    repositories.calendar.save.mockResolvedValue({
      contactBusy: false,
      invitation: "none",
    });
    repositories.contacts.get.mockResolvedValue({
      id: "c",
      name: "Ana Demo",
      email: "test@example.com",
    });
  });
  it("keeps a single dialog through loading and choosing the next available day", async () => {
    const user = userEvent.setup();
    repositories.calendar.availability.mockResolvedValue({
      slots: [],
      nextDay: "2034-01-02",
      nextSlots: ["10:30"],
      duration: 45,
    });
    renderWithProviders(
      <CalendarEditor
        seed={{ day: event.day, slots: true }}
        onClose={vi.fn()}
      />,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Horários livres",
    });
    await user.click(await screen.findByRole("button", { name: "10:30" }));
    expect(screen.getByRole("status", { name: "Carregando" })).toBeVisible();
    expect(
      await screen.findByRole("button", { name: "Cor do evento" }),
    ).toHaveAccessibleDescription("Aleatória");
    expect(screen.getByRole("dialog", { name: "Novo evento" })).toBe(dialog);
    await waitFor(() =>
      expect(repositories.calendar.check).toHaveBeenCalledWith(
        expect.objectContaining({ day: "2034-01-02", start: "10:30" }),
        expect.anything(),
      ),
    );
  });
  it("uses the selected member's duration and labels the custom number", async () => {
    active.role = "ADMIN";
    const user = userEvent.setup();
    repositories.calendar.members.mockResolvedValue({
      members: [{ id: "other", name: "Ana", duration: 30 }],
      nextCursor: null,
    });
    renderWithProviders(
      <CalendarEditor
        seed={{ day: event.day, userId: "other" }}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByRole("radio", { name: "30" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Outra" }));
    expect(screen.getByRole("spinbutton", { name: /Duração/ })).toBeVisible();
  });
  it("keeps another creator's account event read only", async () => {
    renderWithProviders(<CalendarEditor seed={{ event }} onClose={vi.fn()} />);
    expect(await screen.findByText(event.title)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Salvar" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("prefills a shortcut, retains the deal and never invites by default", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(
      <CalendarEditor
        seed={{
          contactId: "c",
          dealId: "d",
          userId: "other",
          day: event.day,
          start: event.start,
        }}
        onClose={onClose}
      />,
    );
    const title = await screen.findByRole("textbox", { name: /Título/ });
    expect(title).toHaveAttribute("placeholder", "Ex. Reunião de alinhamento");
    expect(title).toHaveValue("");
    await user.type(title, "Alinhamento");
    await screen.findByText("Ana Demo");
    await user.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(repositories.calendar.save).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Alinhamento",
        userId: "u",
        contactId: "c",
        dealId: "d",
        duration: 45,
        invite: false,
      }),
      undefined,
    );
  });
  it("keeps the draft and blocks an overlapping slot even if a contact would only warn", async () => {
    repositories.calendar.check.mockResolvedValue({
      occupied: true,
      contactBusy: true,
    });
    const user = userEvent.setup();
    renderWithProviders(
      <CalendarEditor
        seed={{ day: event.day, start: event.start }}
        onClose={vi.fn()}
      />,
    );
    await user.type(
      await screen.findByRole("textbox", { name: /Título/ }),
      "Minha reunião",
    );
    expect(await screen.findByText(/Já existe um evento/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(repositories.calendar.save).not.toHaveBeenCalled();
  });
});
