import { expect, type Locator, type Page } from "@playwright/test";

type Upload = { name: string; mimeType: string; buffer: Buffer };

export class KnowledgeBasePage {
  readonly page: Page;
  readonly sandboxButton: Locator;
  readonly sandbox: Locator;
  readonly question: Locator;
  readonly uploadButton: Locator;
  readonly confirmDialog: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sandboxButton = page.getByRole("button", { name: /^sandbox$/i });
    this.sandbox = page.getByRole("dialog", { name: /^sandbox$/i });
    this.question = this.sandbox.getByRole("textbox", {
      name: /^(pergunta|question)$/i,
    });
    this.uploadButton = page.getByRole("button", {
      name: /^(enviar arquivo|upload file)$/i,
    });
    this.confirmDialog = page.getByRole("alertdialog");
    this.confirmDeleteButton = this.confirmDialog.getByRole("button", {
      name: /^(excluir|delete)$/i,
    });
    this.cancelDeleteButton = this.confirmDialog.getByRole("button", {
      name: /^(cancelar|cancel)$/i,
    });
  }

  async goto() {
    await this.page.goto("/settings?tab=knowledge");
  }

  rowByName(name: string) {
    return this.page.getByRole("row").filter({ hasText: name });
  }

  retryButton(name: string) {
    return this.rowByName(name).getByRole("button", {
      name: /^(tentar novamente|try again)$/i,
    });
  }

  async ask(question: string) {
    await this.question.fill(question);
    await this.question.press("Enter");
  }

  private async chooseFile(button: Locator, file: Upload) {
    await button.click();
    const modal = this.page.getByRole("dialog");
    const [chooser] = await Promise.all([
      this.page.waitForEvent("filechooser"),
      modal.getByTestId("knowledge-dropzone").click(),
    ]);
    await chooser.setFiles(file);
    await modal.getByTestId("app-modal-primary").click();
    await expect(modal).toBeHidden();
  }

  async upload(file: Upload) {
    await this.chooseFile(this.uploadButton, file);
  }

  async replace(name: string, file: Upload) {
    const button = this.rowByName(name).getByRole("button", {
      name: /^(substituir|replace)$/i,
    });
    await this.chooseFile(button, file);
  }

  async download(name: string) {
    const [download] = await Promise.all([
      this.page.waitForEvent("download"),
      this.rowByName(name)
        .getByRole("button", { name: /^(baixar|download)$/i })
        .click(),
    ]);
    return download;
  }

  async clickDelete(name: string) {
    await this.rowByName(name)
      .getByRole("button", { name: /^(excluir|delete)$/i })
      .click();
  }
}
