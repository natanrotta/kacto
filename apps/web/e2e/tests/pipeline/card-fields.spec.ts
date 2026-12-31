import type {
  CustomFieldTemplateDTO,
  PipelineDetailDTO,
} from "@kacto/shared-types";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { retireTestPipeline } from "../../fixtures/pipeline";

test("previews and persists independent contact and deal answers on a pipeline card", async ({
  page,
}) => {
  const suffix = Date.now();
  const label = "Plano " + suffix;
  const template = await apiClient.post<CustomFieldTemplateDTO>(
    "/custom-fields/templates",
    {
      name: "Cadastro " + suffix,
      fields: [{ label, type: "TEXT" }],
    },
  );
  const answers = (value: string) => ({
    templateIds: [template.id],
    values: { [template.fields[0].id]: value },
  });
  const name = "Ana " + suffix;
  const email = "card" + suffix + "@example.com";
  let path: string | undefined;
  let contactId: string | undefined;
  try {
    const { pipeline, stages } = await apiClient.post<PipelineDetailDTO>(
      "/pipeline/pipelines",
      { name: "Vendas " + suffix },
    );
    path = "/pipeline/pipelines/" + pipeline.id;
    contactId = (
      await apiClient.post<{ id: string }>("/contacts", {
        name,
        email,
        customFields: answers("Individual"),
      })
    ).id;
    await apiClient.post(path + "/deals", {
      stageId: stages[0].id,
      contactId,
      customFields: answers("Empresarial"),
    });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/pipeline/" + pipeline.id);
    const card = page.getByRole("article", { name });
    await expect(card).toContainText(email, { timeout: 20000 });
    const gear = page.getByRole("button", {
      name: /Configurações da pipeline|Pipeline settings/i,
    });
    const open = async () => {
      await gear.press("Enter");
      await expect(
        page.getByRole("menuitem", {
          name: /Personalizar cards|Customize cards/i,
        }),
      ).toBeVisible();
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
    };
    const modal = page.getByRole("dialog", {
      name: /Personalizar cards|Customize cards/i,
    });
    await open();
    await expect(modal).toContainText("marina@example.com");
    await modal
      .getByRole("checkbox", { name: /E-mail ou telefone|Email or phone/i })
      .press("Space");
    await expect(modal).not.toContainText("marina@example.com");
    for (const source of [
      /personalizados do negócio|Custom deal fields/i,
      /personalizados do contato|Custom contact fields/i,
    ]) {
      const picker = modal.getByRole("button", { name: source });
      await picker.click();
      await modal.getByRole("option", { name: label }).click();
      await page.keyboard.press("Escape");
      await expect(picker).toContainText(label);
    }
    await expect(
      modal.getByText(/(Negócio|Deal) · /).filter({ hasText: label }),
    ).toBeVisible();
    await expect(
      modal.getByText(/(Contato|Contact) · /).filter({ hasText: label }),
    ).toBeVisible();
    await modal.getByRole("button", { name: /^(Salvar|Save)$/i }).click();
    await expect(modal).toBeHidden();
    await expect(gear).toBeFocused();
    await expect(card).toContainText("Empresarial");
    await expect(card).toContainText("Individual");
    await expect(card).not.toContainText(email);
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(card).toContainText("Empresarial");
    await open();
    await expect(
      modal.getByRole("checkbox", {
        name: /E-mail ou telefone|Email or phone/i,
      }),
    ).not.toBeChecked();
    await expect(
      modal.getByRole("button", {
        name: /personalizados do contato|Custom contact fields/i,
      }),
    ).toContainText(label);
    await expect(modal.getByText("Marina Costa")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gear).toBeFocused();
  } finally {
    if (path) await retireTestPipeline(path);
    if (contactId) await apiClient.delete("/contacts/" + contactId);
    await apiClient.delete("/custom-fields/templates/" + template.id);
  }
});
