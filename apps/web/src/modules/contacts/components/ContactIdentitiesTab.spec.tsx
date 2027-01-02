import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ContactIdentities } from "@/modules/contacts/domain/entities/Contact";
import { renderWithProviders } from "@/test/render";

const toaster = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/design-system/primitives/toaster", () => ({ toaster }));
const recover = vi.hoisted(() => vi.fn());
vi.mock("../infrastructure/repositories/contactMerge", () => ({
  mergeContacts: { recover },
}));
const contacts = vi.hoisted(() => ({ getIdentities: vi.fn() }));
vi.mock("@/core/di/repositories", () => ({ repositories: { contacts } }));

const { ContactIdentitiesTab } = await import("./ContactIdentitiesTab");

const since = "2026-12-01T12:00:00.000Z";
const FOUND: ContactIdentities = {
  marketingStoppedAt: null,
  identities: [
    {
      id: "1",
      channel: "WHATSAPP",
      type: "phone",
      value: "5548991023381",
      since,
    },
    { id: "2", channel: "WHATSAPP", type: "lid", value: "99887766", since },
    {
      id: "3",
      channel: "INSTAGRAM",
      type: "instagram_username",
      value: "ana.lu",
      since,
    },
  ],
  merges: [
    {
      id: "m",
      kind: "merge",
      channel: "INSTAGRAM",
      fromContactId: "old",
      at: since,
      chats: 2,
    },
  ],
};

const render = () =>
  renderWithProviders(<ContactIdentitiesTab contactId="c1" />);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("ContactIdentitiesTab", () => {
  it("lets the operator retrieve verified messages and refreshes the review", async () => {
    contacts.getIdentities
      .mockResolvedValueOnce({
        ...FOUND,
        review: { pending: 2, recoverable: 1, remaining: 5 },
      })
      .mockResolvedValue(FOUND);
    recover.mockResolvedValue(1);
    render();
    await screen.findByText(/Mensagens retidas por conflito/);
    expect(screen.getByText(/Restantes após este lote · 5/)).toBeVisible();
    await userEvent.click(
      await screen.findByRole("button", { name: "Recuperar mensagens" }),
    );
    expect(recover).toHaveBeenCalledWith("c1");
    await waitFor(() =>
      expect(toaster.create).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Mensagens recuperadas · 1",
          type: "success",
        }),
      ),
    );
    expect(
      screen.queryByRole("button", { name: "Recuperar mensagens" }),
    ).toBeNull();
  });

  it("shows each id as people read it, its channel, and who joined", async () => {
    contacts.getIdentities.mockResolvedValue(FOUND);
    render();
    expect(await screen.findByText("@ana.lu")).toBeInTheDocument();
    expect(screen.getByText("99887766")).toBeInTheDocument();
    expect(screen.queryByText("5548991023381")).not.toBeInTheDocument();
    expect(screen.getByText(/99102-3381/)).toBeInTheDocument();
    expect(screen.getAllByText("desde 01/12/2026")).toHaveLength(3);
    expect(
      screen.getByText("Outro cadastro da mesma pessoa se uniu em 01/12/2026"),
    ).toBeInTheDocument();
    expect(screen.getByText("Instagram · 2 conversas")).toBeInTheDocument();
  });

  it("says when no channel knows the contact", async () => {
    contacts.getIdentities.mockResolvedValue({
      marketingStoppedAt: null,
      identities: [],
      merges: [],
    });
    render();
    expect(
      await screen.findByText("Nenhum identificador ainda"),
    ).toBeInTheDocument();
  });

  it("says when the person asked to stop marketing", async () => {
    contacts.getIdentities.mockResolvedValue({
      ...FOUND,
      marketingStoppedAt: since,
    });
    render();
    expect(
      await screen.findByText(/marketing pelo WhatsApp oficial desde 01\/12/),
    ).toBeInTheDocument();
  });

  it("reads again after an error", async () => {
    contacts.getIdentities.mockRejectedValueOnce(new Error("down"));
    contacts.getIdentities.mockResolvedValue(FOUND);
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar de novo" }),
    );
    expect(await screen.findByText("@ana.lu")).toBeInTheDocument();
  });
});
