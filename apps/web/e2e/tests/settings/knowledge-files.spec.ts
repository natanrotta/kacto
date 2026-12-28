import { readFile } from "node:fs/promises";
import { test, expect } from "../../fixtures/auth.fixture";
import { knowledgeFileApi } from "../../fixtures/api-client";
import {
  createUniqueKnowledgeFile,
  uniqueName,
} from "../../fixtures/test-data";
import { KnowledgeBasePage } from "../../pages/settings/KnowledgeBasePage.page";

test.describe("Knowledge files", () => {
  let files: KnowledgeBasePage;
  let original: ReturnType<typeof createUniqueKnowledgeFile>;
  let names: string[];
  let keyword: string;

  test.beforeEach(async ({ page }) => {
    files = new KnowledgeBasePage(page);
    keyword = uniqueName("protocolo").replace(/\W/g, "");
    original = createUniqueKnowledgeFile(`O pedido ${keyword} chega às 18h.`);
    names = [original.name];
    await files.goto();
    await files.upload(original);
    await expect(files.rowByName(original.name)).toBeVisible();
  });

  test.afterEach(async () => {
    try {
      const { data } = await knowledgeFileApi.list();
      for (const file of data) {
        if (names.includes(file.name)) await knowledgeFileApi.delete(file.id);
      }
    } catch {
      // Best-effort cleanup of this test's files on the shared account.
    }
  });

  test("filters by file name and restores the full list", async ({ page }) => {
    const search = page.getByTestId("panel-toolbar").getByRole("textbox");
    await search.fill(keyword + "missing");
    await expect(page.getByTestId("empty-state-action")).toBeVisible();
    await expect(files.rowByName(original.name)).toHaveCount(0);
    await search.fill(original.name.toUpperCase());
    await expect(files.rowByName(original.name)).toBeVisible();
    await search.fill(keyword + "missing");
    await page.getByTestId("empty-state-action").click();
    await expect(search).toHaveValue("");
    await expect(files.rowByName(original.name)).toBeVisible();
  });

  test("opens the drop zone before the chooser and validates dropped files", async ({
    page,
  }) => {
    let choosers = 0;
    page.on("filechooser", () => choosers++);
    await files.uploadButton.click();
    const dialog = page.getByRole("dialog");
    const dropzone = dialog.getByTestId("knowledge-dropzone");
    const submit = dialog.getByTestId("app-modal-primary");
    await expect(dropzone).toBeVisible();
    await expect(dialog).toContainText("10 MB");
    expect(choosers).toBe(0);
    const drop = async (name: string) => {
      const dataTransfer = await page.evaluateHandle((filename) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File(["Documento de teste"], filename, { type: "text/plain" }),
        );
        return dt;
      }, name);
      await dropzone.dispatchEvent("drop", { dataTransfer });
      await dataTransfer.dispose();
    };
    await drop("foto.png");
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(submit).toBeDisabled();
    const name = createUniqueKnowledgeFile("Documento de teste").name;
    names.push(name);
    await drop(name);
    await expect(dropzone).toContainText(name);
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(dialog).toBeHidden();
    await expect(files.rowByName(name)).toBeVisible();
    expect(choosers).toBe(0);
  });

  test("replaces the uploaded text, downloads the new version and deletes it", async ({
    page,
  }) => {
    const replacement = createUniqueKnowledgeFile("Atendimento das 8h às 17h.");
    names.push(replacement.name);
    await files.replace(original.name, replacement);
    const row = files.rowByName(replacement.name);
    await expect(row).toBeVisible();

    await page.reload();
    await expect(row).toBeVisible();
    await expect(files.rowByName(original.name)).toHaveCount(0);
    const download = await files.download(replacement.name);
    expect(download.suggestedFilename()).toBe(replacement.name);
    expect(await readFile(await download.path())).toEqual(replacement.buffer);

    await files.clickDelete(replacement.name);
    await expect(files.confirmDialog).toBeVisible();
    await files.confirmDeleteButton.click();
    await expect(files.confirmDialog).toBeHidden();
    await expect(row).toHaveCount(0);
  });

  test("the sandbox finds a text-only passage and replaces it on the next question", async () => {
    // The isolated API has no OpenAI key. Wait for the worker to publish the text.
    await expect(files.rowByName(original.name)).toContainText(
      /busca por texto|text search/i,
      { timeout: 20000 },
    );
    await expect(files.retryButton(original.name)).toBeEnabled();

    await files.sandboxButton.click();
    await expect(files.sandbox).toBeVisible();
    await files.ask(keyword);
    await expect(files.sandbox).toContainText(original.name);
    await expect(files.sandbox).toContainText(original.buffer.toString());

    const unanswered = "zxqvplmnkj";
    await files.ask(unanswered);
    await expect(files.sandbox).toContainText(unanswered);
    await expect(files.sandbox).toContainText(
      /nenhuma referência encontrada\.|no references found\./i,
    );
    await expect(files.sandbox).not.toContainText(original.name);
    await expect(files.sandbox).not.toContainText(original.buffer.toString());

    await files.question.fill(keyword);
    await files.question.press("Escape");
    await expect(files.sandbox).toBeHidden();
    await files.sandboxButton.click();
    await expect(files.sandbox).toBeVisible();
    await expect(files.question).toHaveValue("");
    await expect(files.sandbox).not.toContainText(unanswered);
  });

  // ── Negative path ──────────────────────────────────────────────────────
  test("canceling deletion preserves the uploaded file", async ({ page }) => {
    await files.clickDelete(original.name);
    await files.cancelDeleteButton.click();
    await expect(files.confirmDialog).toBeHidden();

    await page.reload();
    await expect(files.rowByName(original.name)).toBeVisible();
  });
});
