import { QueryClient } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HomeStageDTO, PlatformFeature } from "@pingo/shared-types";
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

const sales: HomeStageDTO = {
  id: "sales",
  name: "Proposta",
  pipelineId: "p1",
  pipelineName: "Vendas",
  color: "blue",
  count: 12,
  valueCents: 120000,
  warning: 3,
  critical: 6,
};
const support: HomeStageDTO = {
  id: "support",
  name: "Triagem",
  pipelineId: "p2",
  pipelineName: "Suporte",
  color: "purple",
  count: 5,
  valueCents: null,
  warning: 2,
  critical: 0,
};
const pipeline = {
  asOf: "2026-06-30T12:00:00Z",
  open: 17,
  created: days.map(() => ({ count: 3, valueCents: 25000 })),
  won: days.map(() => ({ count: 2, valueCents: 10000 })),
  lost: days.map((_, index) => (index >= 23 ? 1 : 0)),
  stages: [sales, support],
  owners: [{ id: "agent", name: "Lia" }],
  oldest: [
    {
      id: "a",
      stageId: "sales",
      contactName: "Ana",
      avatarRef: "avatar-01",
      enteredAt: "2026-06-20T12:00:00Z",
      valueCents: 28000,
      assignee: null,
    },
    {
      id: "b",
      stageId: "support",
      contactName: "Bruno",
      avatarRef: "avatar-02",
      enteredAt: "2026-06-27T12:00:00Z",
      valueCents: null,
      assignee: null,
    },
  ],
};

function show(features: PlatformFeature[], url = "/") {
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
    { queryClient, initialEntries: [url] },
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
      pipeline,
      ai: {
        agents: [
          {
            id: "agent",
            name: "Lia",
            active: true,
            color: 1,
            paused: true,
            actions: [18, ...Array(28).fill(0), 4],
            pending: 3,
          },
        ],
        pending: [
          {
            id: "request",
            title: "Criar contato",
            agent: { id: "agent", name: "Lia", color: 1 },
            status: "pending",
            createdAt: "2026-06-30T11:00:00Z",
          },
        ],
      },
      campaigns: {
        total: 1,
        upcoming: [
          {
            id: "summer",
            name: "Verão",
            scheduledAt: "2026-07-01T15:00:00Z",
            recipients: 140,
          },
        ],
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
      screen.getByRole("link", { name: /Novos negócios 21/ }),
    ).toBeVisible();
    expect(screen.getByText("66,7%")).toBeVisible();
    expect(screen.getByText("4 ações no período · 3 pendentes")).toBeVisible();
    expect(screen.getByText("Fila pausada")).toBeVisible();
    expect(screen.queryByRole("link", { name: /Lia 4 ações/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Criar contato/ })).toHaveAttribute(
      "href",
      "/ai-actions?action=request",
    );
    expect(
      screen.getByRole("link", { name: /Verão 140 contatos/ }),
    ).toHaveAttribute("href", "/email-marketing?campanha=summer");
    expect(
      screen.getByRole("link", { name: /Conversas não lidas 9/ }),
    ).toHaveAttribute("href", "/inbox");
    expect(
      screen.getByRole("link", { name: /Modelos aprovados 0/ }),
    ).toHaveAttribute("href", "/templates");
    await userEvent.click(screen.getByRole("radio", { name: "30 dias" }));
    expect(within(contact).getByText("30")).toBeVisible();
    expect(screen.getByText("Enviadas 90")).toBeVisible();
    expect(screen.getByText("89,6%")).toBeVisible();
    expect(screen.getByText("22 ações no período · 3 pendentes")).toBeVisible();
    expect(screen.getByText("10 dias")).toBeVisible();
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
      {},
    );
  });

  it.each([
    [32, "Mensagens por semana", 5, 7],
    [365, "Mensagens por mês", 12, 31],
  ] as const)(
    "preserves all %i days of a custom range in the chart",
    async (length, title, groups, first) => {
      const dates = Array.from({ length }, (_, i) =>
        new Date(Date.UTC(2025, 0, i + 1)).toISOString().slice(0, 10),
      );
      vi.spyOn(repositories.home, "overview").mockResolvedValue({
        days: dates,
        messages: dates.map(() => ({ received: 1, sent: 2 })),
      });
      show(["INBOX"], `/?from=${dates[0]}&to=${dates[length - 1]}`);
      const chart = await screen.findByRole("group", { name: title });
      const bars = within(chart).getAllByRole("img");
      expect(bars).toHaveLength(groups);
      expect(bars[0]).toHaveAccessibleName(
        new RegExp(` ${first} recebidas e ${first * 2} enviadas`),
      );
      expect(screen.getByText(`Recebidas ${length}`)).toBeVisible();
      expect(screen.getByText(`Enviadas ${length * 2}`)).toBeVisible();
    },
  );

  it("drills into a single stage and restores the full queue on a second click", async () => {
    const read = vi
      .spyOn(repositories.home, "overview")
      .mockResolvedValueOnce({ days, pipeline })
      .mockResolvedValueOnce({ days, pipeline: { ...pipeline, open: 5 } })
      .mockResolvedValue({ days, pipeline });
    show(["PIPELINE"]);
    await userEvent.click(
      await screen.findByRole("button", { name: /Triagem/ }),
    );
    expect(
      await screen.findByRole("link", { name: /Negócios em aberto 5/ }),
    ).toHaveAttribute("href", "/pipeline/p2?status=OPEN&sort=longestInStage");
    expect(read).toHaveBeenLastCalledWith(
      "acme",
      expect.any(String),
      expect.any(AbortSignal),
      { stageId: "support" },
    );
    expect(screen.queryByText("Ana")).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: /Triagem/, pressed: true }),
    );
    expect(
      await screen.findByRole("link", { name: /Negócios em aberto 17/ }),
    ).toBeVisible();
    expect(screen.getByText("Ana")).toBeVisible();
  });

  it("filters the open value, stage totals and the oldest deals together by origin", async () => {
    const read = vi
      .spyOn(repositories.home, "overview")
      .mockResolvedValueOnce({ days, pipeline })
      .mockResolvedValue({ days, pipeline: { ...pipeline, open: 5 } });
    show(["PIPELINE"]);
    expect(await screen.findByText("7+ dias · 6")).toBeVisible();
    expect(screen.getByText("3–6 dias · 5")).toBeVisible();
    expect(screen.getByText("9 com 3+ dias")).toBeVisible();
    expect(screen.getByText(/R\$\s1\.200,00/)).toBeVisible();
    expect(screen.getByRole("link", { name: /Ana .*10 dias/ })).toHaveAttribute(
      "href",
      "/pipeline/p1?deal=a",
    );
    await userEvent.click(
      screen.getByRole("button", { name: /Todas as origens/ }),
    );
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: "Suporte" }),
    );
    expect(await screen.findByText("3–6 dias · 2")).toBeVisible();
    expect(screen.getByText("7+ dias · 0")).toBeVisible();
    expect(
      screen.getByRole("link", { name: /Bruno .*3 dias/ }),
    ).toHaveAttribute("href", "/pipeline/p2?deal=b");
    expect(
      screen.getByRole("link", { name: /Negócios em aberto 5/ }),
    ).toBeVisible();
    expect(screen.queryByText("Ana")).toBeNull();
    expect(screen.queryByText("Proposta")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Abrir pipeline" }),
    ).toHaveAttribute("href", "/pipeline/p2");
    expect(read).toHaveBeenLastCalledWith(
      "acme",
      expect.any(String),
      expect.any(AbortSignal),
      { pipelineId: "p2" },
    );
  });

  it("does not invent a win rate or upcoming activity on a quiet account", async () => {
    vi.spyOn(repositories.home, "overview").mockResolvedValue({
      days,
      pipeline: {
        ...pipeline,
        open: 0,
        won: [],
        lost: [],
        stages: [],
        owners: [],
        oldest: [],
      },
      campaigns: { total: 0, upcoming: [] },
    });
    show(["PIPELINE", "EMAIL_MARKETING"]);
    expect(await screen.findByText("Nenhum negócio encerrado")).toBeVisible();
    expect(screen.getByText("Nenhum negócio em aberto")).toBeVisible();
    expect(screen.getByText("Nenhuma campanha agendada")).toBeVisible();
    expect(screen.queryByText("Agentes")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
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
