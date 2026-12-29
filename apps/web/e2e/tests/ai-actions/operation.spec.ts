import { checkRouteBudget } from "../../fixtures/metrics";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { uniqueName } from "../../fixtures/test-data";
test("configures and simulates distribution directly from Agents", async ({
  page,
}) => {
  const name = uniqueName("Roteamento");
  const instructions = "Confirme a etapa antes de passar o atendimento.";
  const { agent } = await apiClient.post<{ agent: { id: string } }>(
    "/ai/agents",
    { name, instructions, color: 2, hears: { "chat.message_received": true } },
  );
  const current = await apiClient.post<{ config: { revision: number } }>(
    "/ai/operation",
    { action: "get" },
  );
  try {
    await page.goto("/ai-actions?tab=agents");
    const agents = page.getByTestId("agents-tab");
    await expect(agents).toBeVisible();
    await checkRouteBudget(page, "agents");
    const dialog = page.getByRole("dialog");
    await agents.getByRole("button", { name: "Distribuição" }).click();
    await expect(
      dialog.getByText("Modo da conta", { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    const row = agents.getByText(name, { exact: true });
    await row.click();
    await dialog.getByRole("tab", { name: "Distribuição" }).click();
    await expect(dialog.getByText(/Modo em vigor/)).toBeVisible();
    await dialog.getByText("Adicionar regra", { exact: true }).click();
    const options = page.waitForResponse(
      (response) =>
        response.url().endsWith("/ai/operation") &&
        response.request().postDataJSON()?.action === "choices",
    );
    await dialog.getByTestId("operation-choice-deviceId").click();
    const response = await options;
    expect(response.status()).toBe(200);
    expect((await response.json()).data).toMatchObject({
      meta: { mode: "cursor", limit: 20 },
    });
    await page.keyboard.press("Escape");
    const apply = dialog.getByText("Aplicar alteração", { exact: true });
    await expect(apply).toBeDisabled();
    await dialog.getByText("Simular", { exact: true }).click();
    await expect(apply).toBeEnabled();
    await apply.click();
    await expect(apply).toHaveCount(0);
    await page.keyboard.press("Escape");
    await row.click();
    await dialog.getByRole("tab", { name: "Distribuição" }).click();
    await expect(dialog.getByRole("spinbutton")).toHaveValue("10");
    await dialog.getByRole("tab", { name: "Instruções" }).click();
    await expect(
      dialog.getByRole("textbox", { name: "Instruções do agente" }),
    ).toHaveValue(instructions);
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 390, height: 740 });
    await expect(
      agents.getByRole("button", { name: "Distribuição" }),
    ).toBeVisible();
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
