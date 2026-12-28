import { QueryClient } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PlatformFeature } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { FeatureContext } from "@/core/access/FeatureContext";
import { queryKeys } from "@/core/query/queryKeys";
import { renderWithProviders } from "@/test/render";
import { HomePage } from "./HomePage";

vi.mock("@/modules/auth", () => ({
  useAuth: () => ({ user: { active: { id: "acme", name: "Acme" } } }),
}));

const days = Array.from(
  { length: 30 },
  (_, i) => `2026-06-${String(i + 1).padStart(2, "0")}`,
);

function show(features: PlatformFeature[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  queryClient.setQueryData(queryKeys.aiActions.summary(), { pending: 3 });
  queryClient.setQueryData(queryKeys.conversations.summary(), {
    unreadChats: 9,
  });
  renderWithProviders(
    <FeatureContext.Provider value={features}>
      <HomePage />
    </FeatureContext.Provider>,
    { queryClient },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("HomePage", () => {
  it("switches the local day range without reloading the overview or changing current counts", async () => {
    const read = vi.spyOn(repositories.home, "overview").mockResolvedValue({
      days,
      contacts: { total: 130, created: days.map(() => 1) },
      messages: days.map(() => ({ received: 2, sent: 3 })),
      pipeline: {
        open: 17,
        won: days.map(() => ({ count: 2, valueCents: 10000 })),
      },
      email: days.map(() => ({ sent: 12, delivered: 10, opened: 6 })),
      devices: { connected: 1, total: 3 },
      approvedTemplates: 0,
    });
    show([
      "INBOX",
      "CONTACTS",
      "EMAIL_MARKETING",
      "PIPELINE",
      "AI_ACTIONS",
      "DEVICES",
      "TEMPLATES",
      "WHATSAPP_OFFICIAL",
    ]);
    const contact = await screen.findByRole("link", { name: /Novos contatos/ });
    expect(within(contact).getByText("7")).toBeVisible();
    expect(screen.getByText("130 na base")).toBeVisible();
    expect(screen.getByText("60% de abertura")).toBeVisible();
    expect(screen.getByText(/R\$\s700,00/)).toBeVisible();
    expect(screen.getByText("Recebidas 14")).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Conversas não lidas 9/ }),
    ).toHaveAttribute("href", "/inbox");
    expect(
      screen.getByRole("link", { name: /Modelos aprovados 0/ }),
    ).toHaveAttribute("href", "/templates");
    await userEvent.click(screen.getByRole("radio", { name: "30 dias" }));
    expect(within(contact).getByText("30")).toBeVisible();
    expect(screen.getByText("Enviadas 90")).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Ações da IA pendentes 3/ }),
    ).toHaveAttribute("href", "/ai-actions");
    expect(
      screen.getByRole("link", { name: /Negócios em aberto 17/ }),
    ).toHaveAttribute("href", "/pipeline");
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(
      "acme",
      expect.any(String),
      expect.any(AbortSignal),
    );
  });

  it("keeps the inbox actionable on a quiet account and hides unavailable modules", async () => {
    vi.spyOn(repositories.home, "overview").mockResolvedValue({
      days,
      messages: days.map(() => ({ received: 0, sent: 0 })),
    });
    show(["INBOX"]);
    expect(await screen.findByText("Sem mensagens no período")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Abrir conversas" }),
    ).toHaveAttribute("href", "/inbox");
    expect(screen.queryByText("Novos contatos")).toBeNull();
    expect(screen.queryByText("Ações da IA pendentes")).toBeNull();
  });

  it("retries a failed request and handles a seat without modules", async () => {
    const read = vi
      .spyOn(repositories.home, "overview")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ days });
    show([]);
    await userEvent.click(
      await screen.findByRole("button", { name: "Tentar novamente" }),
    );
    expect(await screen.findByText("Nenhum módulo disponível")).toBeVisible();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
