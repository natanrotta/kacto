import type { Page } from "@playwright/test";
import type {
  CustomFieldTemplateDTO,
  PipelineDetailDTO,
} from "@kacto/shared-types";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { retireTestPipeline } from "../../fixtures/pipeline";

async function chooseField(page: Page, source: string, label: string) {
  await page.getByTestId("filter-field").last().click();
  await page.getByRole("radio", { name: source, exact: true }).click();
  await page.getByPlaceholder("Buscar campo ou modelo").fill(label);
  await page.getByRole("option").filter({ hasText: label }).click();
}

test("combines custom and standard conditions before listing contacts and counting deals", async ({
  page,
}) => {
  const suffix = Date.now();
  const template = await apiClient.post<CustomFieldTemplateDTO>(
    "/custom-fields/templates",
    {
      name: "Cadastro " + suffix,
      fields: [
        { label: "Pontos " + suffix, type: "NUMBER" },
        { label: "Prazo " + suffix, type: "DATE" },
      ],
    },
  );
  const ids: string[] = [];
  let path: string | undefined;
  try {
    const { pipeline, stages } = await apiClient.post<PipelineDetailDTO>(
      "/pipeline/pipelines",
      { name: "Vendas " + suffix },
    );
    path = "/pipeline/pipelines/" + pipeline.id;
    const names = ["Ana " + suffix, "Bia " + suffix];
    for (const [index, name] of names.entries()) {
      const customFields = {
        templateIds: [template.id],
        values: {
          [template.fields[0].id]: index ? 12 : 2,
          [template.fields[1].id]: index ? "2026-07-01" : "2026-06-30",
        },
      };
      const { id } = await apiClient.post<{ id: string }>("/contacts", {
        name,
        email: "fields" + index + suffix + "@example.com",
        customFields,
      });
      ids.push(id);
      await apiClient.post(path + "/deals", {
        stageId: stages[0].id,
        contactId: id,
        valueCents: index ? 1000 : 2000,
        // The same field has different answers on the two records.
        customFields: {
          templateIds: [template.id],
          values: {
            [template.fields[0].id]: index ? 2 : 12,
            [template.fields[1].id]: index ? "2026-06-30" : "2026-07-01",
          },
        },
      });
    }

    await page.goto("/contacts");
    await expect(page.getByText(names[1], { exact: true })).toBeVisible({
      timeout: 20000,
    });
    const advanced = page.getByRole("button", {
      name: "Filtros avançados",
      exact: true,
    });
    await expect(advanced).not.toHaveAttribute("data-active", "true");
    await advanced.click();
    await expect(page.getByTestId("filter-field")).toContainText(
      "Selecione um campo",
    );
    await expect(page.getByTestId("app-modal-primary")).toBeDisabled();
    await chooseField(page, "Contato", "Nome do contato");
    await page.getByPlaceholder("Digite aqui…").fill(String(suffix));
    await page.getByTestId("add-filter-condition").click();
    await chooseField(page, "Negócio", "Pontos " + suffix);
    await page.getByTestId("filter-operator").last().click();
    await page.getByRole("menuitemradio", { name: "Maior que" }).click();
    await page.getByPlaceholder("Digite um número…").fill("9");
    await page.getByTestId("app-modal-primary").click();
    await expect(page.getByTestId("data-table-row")).toHaveCount(1);
    await expect(page.getByTestId("data-table-row")).toContainText(names[0]);
    expect(page.url()).not.toContain(String(suffix));
    await expect(page.getByTestId("field-filters")).toHaveAttribute(
      "data-active",
      "true",
    );
    await page.getByTestId("clear-field-filters").click();
    await expect(advanced).not.toHaveAttribute("data-active", "true");
    await expect(page.getByText(names[1], { exact: true })).toBeVisible();

    await page.goto("/pipeline/" + pipeline.id);
    const cards = page.getByTestId("pipeline-deal-drag");
    await expect(cards).toHaveCount(2, { timeout: 20000 });
    await advanced.click();
    await expect(page.getByTestId("filter-field")).toContainText(
      "Selecione um campo",
    );
    await chooseField(page, "Negócio", "Valor do negócio");
    await page.getByTestId("filter-operator").click();
    await page.getByRole("menuitemradio", { name: "Maior que" }).click();
    await page.getByPlaceholder("0,00").pressSequentially("1500");
    await page.getByTestId("add-filter-condition").click();
    await chooseField(page, "Contato", "Prazo " + suffix);
    await page.getByTestId("filter-operator").last().click();
    await page.getByRole("menuitemradio", { name: "Entre datas" }).click();
    await page.getByLabel("De", { exact: true }).fill("01/07/2026");
    await page.getByLabel("Até", { exact: true }).fill("30/06/2026");
    await expect(page.getByTestId("app-modal-primary")).toBeDisabled();
    await page.getByLabel("De", { exact: true }).fill("01/06/2026");
    await page.getByTestId("app-modal-primary").click();
    await expect(page.getByTestId("pipeline-summary")).toContainText(
      "1 negócio",
    );
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText(names[0]);
    await page.getByTestId("field-filters").click();
    await page.getByRole("radio", { name: /Qualquer condição/ }).click();
    await page.getByTestId("filter-operator").first().click();
    await page.getByRole("menuitemradio", { name: "Menor que" }).click();
    await page.getByTestId("app-modal-primary").click();
    await expect(cards).toHaveCount(2);
    await expect(page.getByTestId("pipeline-summary")).toContainText(
      "2 negócios",
    );
  } finally {
    for (const id of ids) await apiClient.delete("/contacts/" + id);
    if (path) await retireTestPipeline(path);
    await apiClient.delete("/custom-fields/templates/" + template.id);
  }
});
