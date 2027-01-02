import { expect, type Locator, type Page } from "@playwright/test";

export class CalendarConfirmationPage {
  readonly page: Page;
  readonly confirm: Locator;
  readonly thanks: Locator;
  readonly expired: Locator;

  constructor(page: Page) {
    this.page = page;
    this.confirm = page.getByRole("button", {
      name: /confirmar presença|confirm attendance/i,
    });
    this.thanks = page.getByRole("heading", {
      name: /presença confirmada|attendance confirmed/i,
    });
    this.expired = page
      .getByRole("status")
      .filter({ hasText: /este convite expirou|this invitation has expired/i });
  }

  async goto(token: string) {
    await this.page.goto("/calendar/confirm#" + token);
    // Keep the synthetic token out of failure messages, too.
    await expect
      .poll(() => {
        const url = new URL(this.page.url());
        return url.pathname === "/calendar/confirm" && !url.hash && !url.search;
      })
      .toBe(true);
  }
}
