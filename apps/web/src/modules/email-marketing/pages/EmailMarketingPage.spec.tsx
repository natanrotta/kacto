import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { queryKeys } from "@/core/query/queryKeys";
import { makeContact, makeEmailTemplate } from "@/test/factories";
import { renderWithProviders } from "@/test/render";

const repositories = vi.hoisted(() => ({
  emailTemplates: { list: vi.fn(), getById: vi.fn() },
  emailCampaigns: {
    list: vi.fn(),
    quota: vi.fn(),
    preview: vi.fn(),
    create: vi.fn(),
    getById: vi.fn(),
  },
  emailConnection: { get: vi.fn() },
  contacts: { list: vi.fn() },
  tags: { list: vi.fn() },
}));
const active = vi.hoisted(() => ({ role: "ADMIN", features: ["CONTACTS"] }));
vi.mock("@/core/di/repositories", () => ({ repositories }));
vi.mock("@/modules/auth", () => ({
  useAuth: () => ({
    user: { name: "Bia Lima", email: "bia@example.com", active },
  }),
}));
vi.mock(
  "@/modules/email-marketing/application/queries/useEmailCampaigns",
  async (original) => ({
    ...(await original<object>()),
    useEmailCampaignsLive: vi.fn(),
  }),
);

const { EmailMarketingPage } = await import("./EmailMarketingPage");

function Location() {
  return <output data-testid="search">{useLocation().search}</output>;
}
const render = (search: string, queryClient?: QueryClient) =>
  renderWithProviders(
    <>
      <EmailMarketingPage />
      <Location />
    </>,
    { initialEntries: [`/email-marketing${search}`], queryClient },
  );

beforeEach(() => {
  vi.resetAllMocks();
  active.role = "ADMIN";
  repositories.emailTemplates.getById.mockImplementation(async (id: string) => {
    const row = (await repositories.emailTemplates.list()).find(
      (item: { id: string }) => item.id === id,
    );
    if (!row) throw new Error("Template not found");
    return row;
  });
  repositories.emailTemplates.list.mockResolvedValue([
    makeEmailTemplate({ id: "t-1", name: "Convite" }),
    makeEmailTemplate({ id: "t-2", name: "Clínicas" }),
  ]);
  repositories.emailCampaigns.list.mockResolvedValue([]);
  repositories.emailConnection.get.mockResolvedValue(null);
});

describe("EmailMarketingPage", () => {
  it("opens the template of a link in the editor, once", async () => {
    render("?tab=templates&template=t-2");
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText(/^Nome/)).toHaveValue("Clínicas");
    await userEvent.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.getByTestId("search")).toHaveTextContent(
        /^\?tab=templates$/,
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens nothing for a template that is gone", async () => {
    render("?tab=templates&template=gone");
    expect(await screen.findByText("Clínicas")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("starts a campaign with the template of a link", async () => {
    render("?newCampaign=t-2");
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("Clínicas")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.getByTestId("search")).toBeEmptyDOMElement(),
    );
  });

  it("leaves only the campaign in the URL once it is created from a link", async () => {
    repositories.tags.list.mockResolvedValue([]);
    repositories.contacts.list.mockResolvedValue({
      contacts: [makeContact({ id: "ana", name: "Ana", email: "ana@x.com" })],
      nextCursor: null,
      total: 1,
    });
    repositories.emailCampaigns.preview.mockResolvedValue({
      recipients: 1,
      missingVariables: [],
    });
    repositories.emailCampaigns.create.mockResolvedValue({ id: "c-9" });
    repositories.emailCampaigns.getById.mockReturnValue(new Promise(() => {}));
    render("?newCampaign=t-2");
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(await dialog.findByLabelText(/^Nome(?! do)/), "Maio");
    await userEvent.click(dialog.getByRole("button", { name: "Continuar" }));
    await userEvent.click(await dialog.findByRole("checkbox", { name: "Ana" }));
    await userEvent.click(dialog.getByRole("button", { name: "Continuar" }));
    await userEvent.click(
      await dialog.findByRole("button", { name: "Salvar rascunho" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("search")).toHaveTextContent(
        /^\?campanha=c-9$/,
      ),
    );
    expect(repositories.emailCampaigns.create).toHaveBeenCalledWith(
      expect.objectContaining({ templateId: "t-2", name: "Maio" }),
    );
  });

  it("starts a campaign with a template created after the list was read", async () => {
    const old = [makeEmailTemplate({ id: "t-1", name: "Convite" })];
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(queryKeys.emailMarketing.templates(), old);
    void queryClient.invalidateQueries();
    render("?newCampaign=t-2", queryClient);
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText("Clínicas")).toBeInTheDocument();
  });

  it("starts a campaign with none chosen when the template of the link is gone", async () => {
    render("?newCampaign=gone");
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(await dialog.findByLabelText(/^Nome(?! do)/), "Maio");
    await userEvent.click(dialog.getByRole("button", { name: "Continuar" }));
    expect(await dialog.findByText("Escolha um template.")).toBeInTheDocument();
  });

  it("starts none for who cannot create a campaign", async () => {
    active.role = "USER";
    render("?newCampaign=t-2");
    expect(
      await screen.findByRole("tab", { name: "Campanhas" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
