import { expect, type Locator, type Page } from "@playwright/test";

export class CalendarSettingsPage {
  readonly page: Page;
  readonly inherit: Locator;
  readonly account: Locator;
  readonly addMonday: Locator;
  readonly save: Locator;
  readonly saved: Locator;
  readonly invalid: Locator;

  constructor(page: Page) {
    this.page = page;
    this.inherit = page.getByRole("checkbox", {
      name: /usar horários e duração da conta|use account hours and duration/i,
    });
    this.account = page.getByRole("radio", { name: /^(conta|account)$/i });
    this.addMonday = page.getByRole("button", {
      name: /adicionar intervalo · segunda-feira|add time range · monday/i,
    });
    this.save = page.getByRole("button", { name: /^(salvar|save)$/i });
    this.saved = page.getByText(/expediente salvo|working hours saved/i);
    this.invalid = page
      .getByRole("alert")
      .filter({ hasText: /sem sobrepor horários|with no overlaps/i });
  }

  async goto() {
    await this.page.goto("/settings?tab=calendar");
    await expect(this.inherit).toBeVisible({ timeout: 15000 });
  }

  monday(interval: number) {
    const name = new RegExp(`^(segunda-feira|monday) ${interval}$`, "i");
    const group = this.page.getByRole("group", { name });
    return {
      start: group.getByRole("combobox", { name: /início|start time/i }),
      end: group.getByRole("combobox", { name: /fim|end time/i }),
      remove: group.getByRole("button", {
        name: /remover intervalo|remove time range/i,
      }),
    };
  }
}
