import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { uniqueName } from "../../fixtures/test-data";
test("shows automatic subscriptions, simulates routing and restores the original rules", async ({
  page,
}) => {
  const name = uniqueName("Roteamento");
  const { agent } = await apiClient.post<{ agent: { id: string } }>(
    "/ai/agents",
    { name, color: 2, hears: { "chat.message_received": true } },
  );
  const current = await apiClient.post<{ config: { revision: number } }>(
    "/ai/operation",
    { action: "get" },
  );
  try {
    await page.goto("/ai-actions?tab=operation");
    const map = page.getByTestId("operation");
    await expect(map.getByText(name, { exact: true })).toBeVisible();
    await map.getByText(name, { exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: "Distribuição" }).click();
    await dialog.getByText("Adicionar regra", { exact: true }).click();
    const apply = dialog.getByText("Aplicar alteração", { exact: true });
    await expect(apply).toBeDisabled();
    await dialog.getByText("Simular", { exact: true }).click();
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(apply).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(map.getByText(/Prioridade 10/).first()).toBeVisible();
    await map.getByText("O que aconteceu", { exact: true }).click();
    await expect(map.getByText(/Cada decisão/)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 740 });
    await map.getByText("Como funciona", { exact: true }).click();
    await expect(map.getByText(name, { exact: true })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    const updated = await apiClient.post<{ config: { revision: number } }>(
      "/ai/operation",
      { action: "get" },
    );
    if (updated.config.revision !== current.config.revision)
      await apiClient.post("/ai/operation", {
        action: "rollback",
        revision: updated.config.revision,
        target: current.config.revision,
      });
    await apiClient.delete("/ai/agents/" + agent.id);
  }
});
