import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeContact, makeEmailTemplate } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const repositories = vi.hoisted(() => ({
  emailTemplates: { list: vi.fn(), getById: vi.fn() },
  emailCampaigns: { list: vi.fn(), create: vi.fn(), preview: vi.fn() },
  emailConnection: { get: vi.fn() },
  contacts: { list: vi.fn() },
  tags: { list: vi.fn() },
}));
vi.mock("@/modules/auth", () => ({
  useAuth: () => ({ user: { name: "Natan Rocha", email: "natan@x.com" } }),
}));
vi.mock("@/core/di/repositories", () => ({ repositories }));

const { EmailCampaignCreateModal } = await import("./EmailCampaignCreateModal");

const TEMPLATE = makeEmailTemplate({
  id: "t1",
  subject: "Oi, tudo bem?",
  html: "<p>Oi</p>",
});
const CONNECTION = {
  fromName: "Kacto CRM",
  fromEmail: "oi@kacto.com",
  replyTo: null,
};
const ANA = makeContact({ id: "ana", name: "Ana", email: "ana@x.com" });
const BIA = makeContact({ id: "bia", name: "Bia", email: "bia@x.com" });

const render = () => {
  const onCreated = vi.fn();
  renderWithProviders(
    <EmailCampaignCreateModal isOpen onClose={vi.fn()} onCreated={onCreated} />,
  );
  return { onCreated };
};

const fillConfig = async () => {
  await userEvent.type(
    await screen.findByLabelText(/^Nome(?! do)/),
    "Black Friday",
  );
  await userEvent.click(screen.getByRole("button", { name: "Template" }));
  await userEvent.click(
    await screen.findByRole("option", { name: /Boas-vindas/ }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
};

beforeEach(() => {
  vi.resetAllMocks();
  repositories.emailTemplates.getById.mockImplementation(async (id: string) => {
    const row = (await repositories.emailTemplates.list()).find(
      (item: { id: string }) => item.id === id,
    );
    if (!row) throw new Error("Template not found");
    return row;
  });
  repositories.emailTemplates.list.mockResolvedValue([TEMPLATE]);
  repositories.emailCampaigns.list.mockResolvedValue([]);
  repositories.emailConnection.get.mockResolvedValue(null);
  repositories.tags.list.mockResolvedValue([]);
  repositories.contacts.list.mockResolvedValue({
    contacts: [ANA, BIA],
    nextCursor: null,
    total: 2,
  });
  repositories.emailCampaigns.create.mockImplementation(async (input) => ({
    id: "new",
    ...input,
  }));
});

describe("EmailCampaignCreateModal", () => {
  it("asks for a name and a template before going on", async () => {
    render();
    await userEvent.click(
      await screen.findByRole("button", { name: "Continuar" }),
    );
    expect(
      await screen.findByText("Dê um nome à campanha."),
    ).toBeInTheDocument();
    expect(screen.getByText("Escolha um template.")).toBeInTheDocument();
  });

  it("sends the contacts ticked one by one, now", async () => {
    const { onCreated } = render();
    await fillConfig();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Ana" }));
    expect(screen.getByText("1 selecionado")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("1 contato")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enviar agora" }));

    await waitFor(() =>
      expect(repositories.emailCampaigns.create).toHaveBeenCalledWith({
        name: "Black Friday",
        templateId: "t1",
        audience: { kind: "contacts", contactIds: ["ana"] },
        action: "start",
      }),
    );
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ id: "new" }),
    );
  });

  it("reviews the e-mail with the member's data and who has none", async () => {
    repositories.emailTemplates.list.mockResolvedValue([
      { ...TEMPLATE, subject: "Oi, {{contato.primeiro_nome | 'cliente'}}" },
    ]);
    repositories.emailCampaigns.preview.mockResolvedValue({
      missingVariables: [
        { variable: "contato.primeiro_nome", count: 2, hasFallback: true },
      ],
    });
    render();
    await fillConfig();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Ana" }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Oi, Natan")).toBeInTheDocument();
    expect(
      await screen.findByText(
        "Primeiro nome: 2 contatos não têm e recebem o texto alternativo.",
      ),
    ).toBeInTheDocument();
    expect(repositories.emailCampaigns.preview).toHaveBeenCalledWith(
      { audience: { kind: "contacts", contactIds: ["ana"] }, templateId: "t1" },
      expect.anything(),
    );
  });

  it("warns about what the template still has to replace", async () => {
    repositories.emailTemplates.list.mockResolvedValue([
      makeEmailTemplate({
        id: "t1",
        subject: "[Desconto] no [seu produto]",
        html: '<p>Oi. [a] [b] [c]</p><a href="[link]">Ver</a>',
      }),
    ]);
    render();
    await fillConfig();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Ana" }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(
      await screen.findByText(
        "O template tem [Desconto], [seu produto], [a], [b], [c] e mais 1.",
      ),
    ).toBeInTheDocument();
    // It warns, and does not stop who means it.
    expect(screen.getByRole("button", { name: "Enviar agora" })).toBeEnabled();
  });

  it("sends every contact of the filter on select all, as a draft", async () => {
    render();
    await fillConfig();
    await userEvent.click(
      await screen.findByRole("checkbox", { name: /Selecionar todos/ }),
    );
    expect(screen.getByText("2 selecionados")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar rascunho" }),
    );
    await waitFor(() =>
      expect(repositories.emailCampaigns.create).toHaveBeenCalledWith({
        name: "Black Friday",
        templateId: "t1",
        audience: { kind: "filter" },
        action: "draft",
      }),
    );
  });

  it("sends with a name and a reply-to of its own, and reviews them", async () => {
    repositories.emailConnection.get.mockResolvedValue(CONNECTION);
    render();
    await userEvent.type(
      await screen.findByLabelText("Nome do remetente"),
      " Ana, da Kacto CRM ",
    );
    await userEvent.type(
      screen.getByLabelText("Responder para"),
      "ana@kacto.com",
    );
    await fillConfig();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Ana" }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(
      await screen.findByText("De: Ana, da Kacto CRM <oi@kacto.com>"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Responder para: ana@kacto.com"),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enviar agora" }));
    await waitFor(() =>
      expect(repositories.emailCampaigns.create).toHaveBeenCalledWith(
        expect.objectContaining({
          fromName: "Ana, da Kacto CRM",
          replyTo: "ana@kacto.com",
        }),
      ),
    );
  });

  it("refuses a sender the header cannot take, even in a draft", async () => {
    render();
    await userEvent.type(
      await screen.findByLabelText("Nome do remetente"),
      "Ana <x>",
    );
    await userEvent.type(screen.getByLabelText("Responder para"), "ana");
    await fillConfig();
    expect(
      await screen.findByText(/^O nome não pode ter < > " nem quebra de linha/),
    ).toBeInTheDocument();
    expect(screen.getByText("Informe um e-mail válido.")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Salvar rascunho" }),
    );
    expect(repositories.emailCampaigns.create).not.toHaveBeenCalled();
  });

  it("reviews a raw text e-mail as text", async () => {
    repositories.emailTemplates.list.mockResolvedValue([
      makeEmailTemplate({
        id: "t1",
        subject: "Uma dúvida",
        format: "TEXT",
        html: null,
        text: "Oi, {{contato.primeiro_nome}}!",
      }),
    ]);
    render();
    await fillConfig();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Ana" }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect((await screen.findByRole("document")).textContent).toMatch(
      /^Oi, Natan!\n/,
    );
  });
});
