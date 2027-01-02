import { expect, type Locator, type Page } from "@playwright/test";

export class CalendarPage {
  readonly page: Page;
  readonly pageTitle: Locator;
  readonly shortcut: Locator;
  readonly addButton: Locator;
  readonly month: Locator;
  readonly week: Locator;
  readonly day: Locator;
  readonly next: Locator;
  readonly previous: Locator;
  readonly today: Locator;
  readonly more: Locator;
  readonly retry: Locator;
  readonly occupiedError: Locator;
  readonly filters: Locator;
  readonly filterDate: Locator;
  readonly calendars: Locator;
  readonly filterStatus: Locator;
  readonly search: Locator;
  readonly freeTimes: Locator;
  readonly editor: Locator;
  readonly title: Locator;
  readonly color: Locator;
  readonly mint: Locator;
  readonly owner: Locator;
  readonly status: Locator;
  readonly date: Locator;
  readonly start: Locator;
  readonly contact: Locator;
  readonly invite: Locator;
  readonly invited: Locator;
  readonly invalidates: Locator;
  readonly resend: Locator;
  readonly save: Locator;
  readonly cancel: Locator;
  readonly saved: Locator;
  readonly titleError: Locator;
  readonly busy: Locator;
  readonly invalidTime: Locator;
  readonly slots: Locator;
  readonly durationOptions: Locator;
  readonly otherDuration: Locator;
  readonly minutes: Locator;
  readonly noSlots: Locator;
  readonly nextSlots: Locator;

  constructor(page: Page) {
    this.page = page;
    this.shortcut = page.getByRole("button", {
      name: /^(agendar evento|schedule event)$/i,
    });
    this.pageTitle = page.getByRole("heading", {
      name: /^(agenda|calendar)$/i,
    });
    this.addButton = page.getByRole("button", {
      name: /^(novo evento|new event)$/i,
    });
    const view = page.getByRole("radiogroup", {
      name: /^(visualização|view)$/i,
    });
    this.month = view.getByRole("radio", { name: /^(mês|month)$/i });
    this.week = view.getByRole("radio", { name: /^(semana|week)$/i });
    this.day = view.getByRole("radio", { name: /^(dia|day)$/i });
    this.next = page.getByRole("button", {
      name: /próximo período|next period/i,
    });
    this.previous = page.getByRole("button", {
      name: /período anterior|previous period/i,
    });
    this.today = page.getByRole("button", { name: /^(hoje|today)$/i });

    this.more = page.getByRole("button", { name: /^\+\d+ (mais|more)$/i });
    this.retry = page.getByRole("button", { name: /tentar de novo|retry/i });
    this.occupiedError = page.getByText(
      /este horário já está ocupado|that time is already booked/i,
    );
    this.filters = page.getByRole("button", { name: /^(filtros|filters)$/i });
    this.filterDate = page.getByRole("textbox", { name: /^(data|date)$/i });
    this.calendars = page.getByRole("combobox", {
      name: /^(agendas|calendars)$/i,
    });
    this.filterStatus = page.getByRole("combobox", {
      name: /^(situação|status)$/i,
    });
    this.search = page.getByRole("textbox", {
      name: /buscar por título|search by title/i,
    });
    this.freeTimes = page.getByRole("button", {
      name: /^(horários livres|free times)$/i,
    });

    this.editor = page.getByRole("dialog", {
      name: /^(novo evento|new event|editar evento|edit event|horários livres|free times)$/i,
    });
    this.color = this.editor.getByRole("button", {
      name: /cor do evento|event color/i,
    });
    this.mint = this.editor.getByRole("button", { name: /^(menta|mint)$/i });
    this.title = this.editor.getByRole("textbox", { name: /título|title/i });
    this.owner = this.editor.getByRole("combobox", {
      name: /agenda de|calendar of/i,
    });
    this.status = this.editor.getByRole("combobox", {
      name: /situação|status/i,
    });
    this.date = this.editor.getByRole("textbox", { name: /data|date/i });
    this.start = this.editor.getByRole("combobox", {
      name: /início|start time/i,
    });
    this.contact = this.editor.getByRole("button", {
      name: /^(contato|contact)$/i,
    });
    this.invite = this.editor.getByRole("checkbox", {
      name: /enviar convite por e-mail|send email invitation/i,
    });
    this.invited = page.getByText(
      /evento salvo e convite solicitado|event saved and invitation requested/i,
    );
    this.invalidates = this.editor.getByText(
      /alterações invalidam o convite|changes invalidate the last invitation/i,
    );
    this.resend = this.editor.getByRole("checkbox", {
      name: /enviar novo convite|send a new invitation/i,
    });
    this.save = this.editor.getByRole("button", { name: /^(salvar|save)$/i });
    this.cancel = this.editor.getByRole("button", {
      name: /^(cancelar|cancel)$/i,
    });
    this.saved = page.getByText(/^(evento salvo|event saved)$/i);
    this.titleError = this.editor.getByText(/informe um título|enter a title/i);
    this.busy = this.editor.getByRole("alert").filter({
      hasText: /já existe um evento|already has an event/i,
    });
    this.invalidTime = this.editor.getByRole("alert").filter({
      hasText: /deve terminar no mesmo dia|must end on the same day/i,
    });
    this.durationOptions = this.editor.getByRole("radiogroup", {
      name: /duração|duration/i,
    });
    this.otherDuration = this.durationOptions.getByRole("radio", {
      name: /outra|custom/i,
    });
    this.minutes = this.editor.getByRole("spinbutton", {
      name: /duração|duration/i,
    });
    this.slots = this.editor.getByRole("button", {
      name: /horários livres|free times/i,
    });
    this.noSlots = this.editor.getByText(/sem horários livres|no free time/i);
    this.nextSlots = this.editor.getByText(/próximos horários|available on/i);
  }

  async goto(day: string) {
    // Pin the browser to the test week. The server's real clock still governs availability.
    await this.page.clock.setFixedTime(new Date(day + "T08:00:00-03:00"));
    await this.page.goto("/calendar");
    await expect(this.pageTitle).toBeVisible({ timeout: 15000 });
  }

  event(title: string) {
    return this.page.getByRole("button", { name: "· " + title + " ·" });
  }

  cell(day: string, time?: string) {
    const labels = ["pt-BR", "en"].map((locale) =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: time ? "medium" : "full",
        timeZone: "UTC",
      }).format(new Date(day)),
    );
    const name = new RegExp(
      `^(criar evento em|create event on) (${labels.join("|")})${time ? " " + time : ""}$`,
      "i",
    );
    return this.page.getByRole("button", { name });
  }

  async applyFilters() {
    const dialog = this.page.getByRole("dialog", {
      name: /^(filtros|filters)$/i,
    });
    await dialog
      .getByRole("button", { name: /aplicar filtros|apply filters/i })
      .click();
    await expect(dialog).toBeHidden();
  }
  async clickAdd() {
    await this.addButton.click();
    await expect(this.title).toBeVisible();
  }

  async openEvent(title: string) {
    await this.event(title).click();
    await expect(this.title).toHaveValue(title);
  }

  async choose(field: Locator, name: RegExp) {
    await field.click();
    await this.page.getByRole("option", { name }).click();
  }

  async selectContact(name: string) {
    await this.contact.click();
    await this.editor
      .getByRole("textbox", { name: /buscar nome|search name/i })
      .fill(name);
    await this.editor.getByRole("option", { name }).click();
    await expect(this.contact).toContainText(name);
  }

  duration(minutes: number) {
    return this.editor.getByRole("radio", {
      name: String(minutes),
      exact: true,
    });
  }

  slot(time: string) {
    return this.editor.getByRole("button", { name: time, exact: true });
  }

  async localDate(field: Locator, day: string) {
    const [year, month, date] = day.split("-");
    const monthFirst = (await field.getAttribute("placeholder"))?.startsWith(
      "mm",
    );
    return (monthFirst ? [month, date, year] : [date, month, year]).join("/");
  }

  async setTime(time: string) {
    await this.start.click();
    await expect(this.start).toHaveAttribute("aria-expanded", "true");
    // The input expands before the listbox is mounted and positioned.
    const suggestions = this.editor.getByRole("listbox");
    await expect(suggestions).toBeInViewport();
    await this.start.fill(time);
    await this.start.press("Tab");
    await expect(this.start).toHaveAttribute("aria-expanded", "false");
    await expect(suggestions).toBeHidden();
    await expect(this.start).not.toBeFocused();
    await expect(this.start).toHaveValue(time);
  }

  async submit() {
    await this.save.click();
    await expect(this.editor).toBeHidden();
  }
}
