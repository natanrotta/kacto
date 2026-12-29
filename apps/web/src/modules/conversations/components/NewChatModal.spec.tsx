import { chooseOption, openSelect } from "@/test/chooseOption";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorCodes } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import {
  makeChat,
  makeContact,
  makeInstagramDevice,
  makeOfficialDevice,
  makeWhatsAppDevice,
} from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const repositories = vi.hoisted(() => ({
  contacts: { list: vi.fn() },
  conversations: { startChat: vi.fn(), findInboxChats: vi.fn() },
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));
const toaster = vi.hoisted(() => ({ create: vi.fn(), isVisible: vi.fn() }));
vi.mock("@/design-system/primitives/toaster", () => ({ toaster }));

const { NewChatModal } = await import("./NewChatModal");
const { startsChats } =
  await import("@/modules/conversations/utils/startsChats");
const { conversations } = repositories;

const DEVICES = [
  makeWhatsAppDevice({ id: "qr", name: "Vendas" }),
  makeWhatsAppDevice({ id: "off", name: "Desligado", status: "DISCONNECTED" }),
  makeOfficialDevice({ id: "official", name: "Oficial" }),
  makeInstagramDevice({ id: "insta", name: "Loja" }),
];

const renderModal = (devices = DEVICES) => {
  const onStarted = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(
    <NewChatModal
      isOpen
      onClose={onClose}
      devices={devices}
      onStarted={onStarted}
    />,
  );
  return { onStarted, onClose };
};

const deviceSelect = () =>
  screen.getByRole("combobox", { name: "Dispositivo" });
const phoneField = () => screen.getByRole("textbox", { name: "Número" });
const submit = () =>
  userEvent.click(screen.getByRole("button", { name: "Abrir conversa" }));

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  conversations.findInboxChats.mockResolvedValue([]);
});

describe("startsChats", () => {
  it("is WhatsApp, by QR code or official, that can send now", () => {
    expect(DEVICES.filter(startsChats).map(({ id }) => id)).toEqual([
      "qr",
      "official",
    ]);
  });
});

describe("NewChatModal", () => {
  it("looks up a contact only when opened and starts with its full number", async () => {
    repositories.contacts.list.mockResolvedValue({
      contacts: [makeContact()],
      nextCursor: null,
    });
    conversations.startChat.mockResolvedValue(makeChat());
    renderModal();
    expect(repositories.contacts.list).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Contato" }));
    await userEvent.type(
      await screen.findByPlaceholderText("Nome, e-mail ou telefone"),
      "ana@exemplo.com",
    );
    await userEvent.click(await screen.findByText("Ana Souza"));
    expect(repositories.contacts.list).toHaveBeenCalledWith(
      expect.objectContaining({ search: "ana@exemplo.com" }),
      expect.anything(),
    );
    await submit();
    await waitFor(() =>
      expect(conversations.startChat).toHaveBeenCalledWith(
        "qr",
        "5548991023381",
      ),
    );
  });

  it("offers an unknown number but never extracts a number from an email", async () => {
    repositories.contacts.list.mockResolvedValue({
      contacts: [],
      nextCursor: null,
    });
    renderModal();
    await userEvent.click(screen.getByRole("button", { name: "Contato" }));
    const input = await screen.findByPlaceholderText(
      "Nome, e-mail ou telefone",
    );
    await userEvent.type(input, "48999999999@example.com");
    await screen.findByText("Nenhum contato com telefone encontrado");
    expect(screen.queryByText("Usar este número")).not.toBeInTheDocument();
    await userEvent.clear(input);
    await userEvent.type(input, "48999999999");
    await userEvent.click(await screen.findByText("Usar este número"));
    expect(phoneField()).toHaveValue("+5548999999999");
  });

  it("offers only the WhatsApp devices that are connected", async () => {
    renderModal();
    const list = await openSelect(deviceSelect());
    const options = list
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options).toEqual(["Vendas", "Oficial"]);
  });

  it("opens the chat of the number, with its country code", async () => {
    const chat = makeChat({ id: "c1", deviceId: "qr" });
    conversations.startChat.mockResolvedValue(chat);
    const { onStarted, onClose } = renderModal();

    await userEvent.type(phoneField(), "48999999999");
    expect(screen.getByRole("status")).toHaveTextContent(
      "A conversa será com +55 (48) 99999-9999.",
    );
    await submit();

    await waitFor(() =>
      expect(conversations.startChat).toHaveBeenCalledWith(
        "qr",
        "5548999999999",
      ),
    );
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(chat));
    expect(onClose).toHaveBeenCalled();
  });

  it("refuses a number that is too short, before asking the API", async () => {
    renderModal();
    await userEvent.type(phoneField(), "123");
    await submit();

    expect(
      await screen.findByText(/Digite o número com DDD/),
    ).toBeInTheDocument();
    expect(conversations.startChat).not.toHaveBeenCalled();
  });

  it("says under the field why the API refused the number", async () => {
    conversations.startChat.mockRejectedValue(
      new AppError(
        "Número sem WhatsApp",
        ErrorCodes.NUMBER_NOT_ON_WHATSAPP,
        422,
      ),
    );
    const { onStarted } = renderModal();
    await userEvent.type(phoneField(), "48999999999");
    await submit();

    expect(await screen.findByText("Número sem WhatsApp")).toBeInTheDocument();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it("warns about templates on an official number", async () => {
    renderModal();
    expect(screen.queryByText(/precisa ser um modelo/)).not.toBeInTheDocument();

    await chooseOption(deviceSelect(), "Oficial");

    expect(screen.getByText(/precisa ser um modelo/)).toBeInTheDocument();
  });

  it("says what to connect when no device can start one", () => {
    renderModal([makeInstagramDevice()]);
    expect(
      screen.getByText(/Conecte um dispositivo do WhatsApp/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Abrir conversa" }),
    ).toBeDisabled();
  });
});
